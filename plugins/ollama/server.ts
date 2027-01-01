import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { z } from 'zod'
import type { PlatformResult, PlatformRuntime, PluginContext, SessionRecord } from '../../core/contract'
import { createSavedJson } from '../../core/saved-json'

const KEEP_FOR = 30 * 24 * 60 * 60_000
/** Ollama writes each question to its log, and before 0.41 it has no /metrics. So don't ask for that every time. */
const ASK_METRICS_AGAIN = 10 * 60_000
const MOST_BYTES = 1 << 20

const count = z.number().nonnegative()
const counters = z.object({ requests: count, prompt: count, cached: count, completion: count })
type Counters = z.infer<typeof counters>

const savedState = z.object({
  /** What the server's counters said last. */
  last: counters.optional(),
  days: z.array(z.object({
    date: z.iso.date(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    models: z.array(z.string()),
    /** Added that day. Missing if the server reported no counts. */
    added: counters.optional(),
  })),
})
type State = z.infer<typeof savedState>

const loadedModels = z.object({ models: z.array(z.object({ name: z.string().min(1).max(200), expires_at: z.string() })) })

interface Metrics extends Counters {
  /** A request is being answered, or waits for it. */
  busy: boolean
  /** Changes whenever a model is loaded or unloaded. */
  memory: string
}

/** From `GET /metrics`, in the Prometheus text format. Undefined when it isn't Ollama's. */
export function parseMetrics(text: string): Metrics | undefined {
  const sums = new Map<string, number>()
  for (const line of text.split('\n')) {
    const [, name, value] = /^ollama_(\w+)(?:\{[^}]*\})? (\d+(?:\.\d+)?(?:e[+-]?\d+)?)$/.exec(line) ?? []
    if (name) sums.set(name, (sums.get(name) ?? 0) + Number(value))
  }
  if (!sums.has('requests_total')) return undefined
  const of = (name: string) => sums.get(name) ?? 0
  return {
    requests: of('requests_total'),
    prompt: of('prompt_tokens_total'),
    cached: of('cached_tokens_total'),
    completion: of('completion_tokens_total'),
    busy: of('requests_running') + of('requests_waiting') > 0,
    memory: `${of('model_loads_total')} ${of('memory_bytes')}`,
  }
}

/** The body of a good answer from this computer, or undefined. It follows no redirects and uses no proxy. */
const get = (port: number, where: string, timeout: number) => new Promise<string | undefined>((resolve) => {
  const request = http.get({ host: '127.0.0.1', port, path: where, agent: false, signal: AbortSignal.timeout(timeout) }, (response) => {
    const parts: Buffer[] = []
    let size = 0
    response.on('data', (part: Buffer) => {
      parts.push(part)
      size += part.length
      if (size > MOST_BYTES) request.destroy()
    })
    response.on('end', () => resolve(response.statusCode === 200 ? Buffer.concat(parts).toString('utf8') : undefined))
    response.on('error', () => resolve(undefined))
    response.on('close', () => resolve(undefined))
  })
  request.on('error', () => resolve(undefined))
})

const parsePort = (text: string) => (/^\d{1,5}$/.test(text) && Number(text) >= 1 && Number(text) <= 65535 ? Number(text) : undefined)

const localDate = (at: number) => {
  const day = new Date(at)
  return [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
}

/** What was added since last time. A counter that fell began again at 0, because the server restarted. */
function rise(now: Counters, last: Counters | undefined): Counters {
  if (!last) return { requests: 0, prompt: 0, cached: 0, completion: 0 }
  const restarted = now.requests < last.requests || now.prompt < last.prompt || now.cached < last.cached || now.completion < last.completion
  const since = (key: keyof Counters) => (restarted ? now[key] : now[key] - last[key])
  return { requests: since('requests'), prompt: since('prompt'), cached: since('cached'), completion: since('completion') }
}

interface Options {
  /** Ollama's own folder. Only whether it is there matters. */
  dir: string
  /** Operator's own folder for this plugin. */
  dataDir: string
  /** As the person typed it. */
  port: string
  log: PluginContext['log']
  now?(): number
  timeout?: number
}

/** What Ollama's server does, whoever uses it: one session for each day that it was used. Only ever asks, and only this computer. */
export function createServer({ dir, dataDir, port: typed, log, now = Date.now, timeout = 2000 }: Options) {
  const port = parsePort(typed.trim())
  const file = createSavedJson({ file: path.join(dataDir, 'server.json'), schema: savedState, empty: { days: [] }, log })
  let state: State | undefined
  let noMetricsSince: number | undefined
  /** The models at the last look, with when each unloads, and the metrics that came with them. */
  let models = new Map<string, string>()
  let before: Metrics | undefined
  let busy: Promise<SessionRecord[]> | undefined
  /** Whether the last look found the server. Ollama logs each question, so this answers the next `detect`. */
  let seen: boolean | undefined

  async function askModels(): Promise<Map<string, string> | undefined> {
    try {
      const { models } = loadedModels.parse(JSON.parse(await get(port!, '/api/ps', timeout) ?? ''))
      return new Map(models.map(({ name, expires_at }) => [name, expires_at]))
    } catch {
      return undefined
    }
  }

  async function askMetrics(at: number): Promise<Metrics | undefined> {
    if (noMetricsSince !== undefined && at - noMetricsSince < ASK_METRICS_AGAIN) return undefined
    const metrics = parseMetrics(await get(port!, '/metrics', timeout) ?? '')
    noMetricsSince = metrics ? undefined : at
    return metrics
  }

  async function look(): Promise<SessionRecord[]> {
    state ??= await file.load()
    if (port === undefined) return []
    const at = now()
    const metrics = await askMetrics(at)
    const same = metrics && before && metrics.memory === before.memory && metrics.requests === before.requests
    const open = same ? models : await askModels()
    seen = Boolean(open)
    // Off, or another program.
    if (!open) {
      models = new Map()
      before = undefined
      // So that an update is seen as soon as the server is back.
      noMetricsSince = undefined
      return records(at, 'ended')
    }

    const added = metrics && rise(metrics, state.last)
    // Ollama puts off unloading a model each time it has answered with it.
    const used = [...open].some(([name, expires]) => models.has(name) && models.get(name) !== expires)
    const working = metrics ? metrics.busy || added!.requests > 0 || added!.prompt > 0 || added!.completion > 0 : used
    models = open
    before = metrics
    if (working || open.size) note(at, { names: [...open.keys()], added, working })
    if (metrics) {
      const { requests, prompt, cached, completion } = metrics
      state.last = { requests, prompt, cached, completion }
    }
    state.days = state.days.filter(({ date }) => at - Date.parse(date) <= KEEP_FOR)
    await file.save(state)
    return records(at, working ? 'running' : open.size ? 'idle' : 'ended')
  }

  /** Adds to today. */
  function note(at: number, { names, added, working }: { names: string[]; added?: Counters; working: boolean }): void {
    const date = localDate(at)
    const time = new Date(at).toISOString()
    let today = state!.days.find((day) => day.date === date)
    if (!today) {
      today = { date, createdAt: time, updatedAt: time, models: [] }
      state!.days.push(today)
    }
    if (working) today.updatedAt = time
    today.models = [...new Set([...today.models, ...names])]
    if (added) {
      const sum = today.added
      today.added = sum ? {
        requests: sum.requests + added.requests, prompt: sum.prompt + added.prompt,
        cached: sum.cached + added.cached, completion: sum.completion + added.completion,
      } : added
    }
  }

  const records = (at: number, status: SessionRecord['status']) =>
    state!.days.map((day) => recordOf(day, day.date === localDate(at) ? status : 'ended'))

  return {
    async detect(): Promise<PlatformResult<'detect'>> {
      if (!fs.existsSync(dir)) return { available: false, problem: 'not-installed', reason: `It looked in ${dir}` }
      if (port === undefined) return { available: false, problem: 'needs-setup', reason: 'The port has to be a whole number from 1 to 65535. Ollama uses 11434 unless you changed it.' }
      state ??= await file.load()
      const on = seen ?? Boolean(await askModels())
      seen = undefined
      if (on) return { available: true }
      const off = `Ollama's server isn't running, or doesn't use port ${port}.`
      // Earlier days stay in sight while the server is off.
      return state.days.length
        ? { available: true, reason: `${off} What it did earlier is still here.` }
        : { available: false, reason: `${off} Nothing is wrong: it starts to show when the server does.` }
    },
    scan: () => busy ??= look().finally(() => { busy = undefined }),
  } satisfies PlatformRuntime
}

function recordOf({ date, createdAt, updatedAt, models, added }: State['days'][number], status: SessionRecord['status']): SessionRecord {
  const tokens = added && {
    inputTokens: Math.max(0, added.prompt - added.cached), cacheReadTokens: added.cached, cacheCreationTokens: 0, outputTokens: added.completion,
  }
  return {
    nativeId: `server-${date}`,
    title: 'Ollama server',
    createdAt,
    updatedAt,
    status,
    kind: 'chat',
    promptCount: added?.requests ?? 0,
    toolsUsed: [],
    agentTypes: [],
    models,
    contextMissing: 'not-recorded',
    badges: ['SERVER'],
    where: 'server',
    ...(tokens ? {
      // As for every agent, a day's input includes what came from the cache.
      daily: [{ date, inputTokens: added.prompt, outputTokens: added.completion }],
      // The server doesn't count by model.
      usage: { ...tokens, byModel: [{ model: 'Every Ollama model', ...tokens }] },
    } : {}),
  }
}
