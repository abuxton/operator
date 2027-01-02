import type { SessionRecord, SessionUsage } from '../../../core/contract'
import type { ForEachLine } from './files'

// The forms are in Grok's source, xai-grok-shell/src/session and xai-grok-session-events (read on 2027-01-02).

type Json = Record<string, unknown>
const object = (value: unknown): Json => (value && typeof value === 'object' && !Array.isArray(value) ? value as Json : {})
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const text = (value: unknown): string | undefined => (typeof value === 'string' && value.trim() ? value : undefined)
const count = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : 0)
const isoTime = (value: unknown): string | undefined => {
  const time = typeof value === 'string' ? Date.parse(value) : typeof value === 'number' ? value : NaN
  return Number.isNaN(time) || Math.abs(time) > 8.64e15 ? undefined : new Date(time).toISOString()
}
function localDay(iso: string): string {
  const date = new Date(iso)
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
}
const parsed = (line: string): Json => { try { return object(JSON.parse(line)) } catch { return {} } }
/** `owner/name`, and never the address, which can hold a password. */
const repositoryOf = (url?: string) => /[/:]([^/:@\s]+\/[^/:@\s]+?)(?:\.git)?\/?$/.exec(url ?? '')?.[1]

export interface Summary {
  id: string; cwd?: string; title?: string; createdAt: string; updatedAt: string; repository?: string; branch?: string; model?: string
  kind?: string; hidden: boolean; window?: number
  /** When it was split off another session. What is older than this was copied from there. */
  forkedAt?: string
}

/** What summary.json says. Undefined when it isn't in a form we know. */
export function readSummary(content: string): Summary | undefined {
  const data = parsed(content)
  const { id, cwd } = object(data.info)
  const createdAt = isoTime(data.created_at)
  if (!text(id) || !createdAt) return undefined
  const kind = text(data.session_kind)
  return {
    id: id as string, cwd: text(cwd), title: text(data.generated_title), createdAt, updatedAt: isoTime(data.last_active_at) ?? isoTime(data.updated_at) ?? createdAt,
    repository: list(data.git_remotes).map((url) => repositoryOf(text(url))).find(Boolean), branch: text(data.head_branch), model: text(data.current_model_id),
    kind, hidden: typeof data.hidden === 'boolean' ? data.hidden : Boolean(kind?.startsWith('subagent')), window: count(data.context_window) || undefined, forkedAt: isoTime(data.forked_at),
  }
}

export interface Activity {
  /** When the turn that is open now began. */
  openSince?: string
  lastAt?: string
  /** Since when it asks for permission, if it does. */
  asksSince?: string
  /** It asked a question, or for a yes to its plan. */
  question: boolean
  doing?: SessionRecord['doing']
  toolsUsed: string[]
  tools: { count: number; lastAt?: string }
}

const QUESTIONS = ['ask_user_question', 'exit_plan_mode']
const DOING: Record<string, SessionRecord['doing']> = {
  read_file: 'reading', grep: 'reading', list_dir: 'reading', write: 'editing', search_replace: 'editing',
  run_terminal_command: 'running', monitor: 'running', get_command_or_subagent_output: 'running', spawn_subagent: 'helpers',
}

/** What events.jsonl says was done, and is being done. Null when the read failed part-way. */
export async function readEvents(file: string, readLines: ForEachLine): Promise<Activity | null> {
  const toolsUsed = new Set<string>()
  const tools: Activity['tools'] = { count: 0 }
  let openSince: string | undefined
  let lastAt: string | undefined
  /** The names of tools that haven't finished, and the requests for permission without an answer. A name can be there twice. */
  let pending: string[] = []
  let asked: { name: unknown; at: string }[] = []
  const without = <T>(items: T[], is: (item: T) => boolean) => items.filter((_, index) => index !== items.findIndex(is))

  const complete = await readLines(file, (line) => {
    const event = parsed(line)
    const at = isoTime(event.ts)
    if (!at) return
    const name = text(event.tool_name)
    lastAt = at
    switch (event.type) {
      case 'turn_started':
      case 'turn_ended':
        openSince = event.type === 'turn_started' ? at : undefined
        pending = []
        asked = []
        return
      case 'tool_started':
        if (!name) return
        toolsUsed.add(name)
        tools.count++
        tools.lastAt = at
        pending.push(name)
        return
      case 'tool_completed':
        pending = without(pending, (each) => each === name)
        return
      case 'mcp_tool_call_started':
        if (name && text(event.server_name)) toolsUsed.add(`mcp__${event.server_name}__${name}`)
        return
      case 'permission_requested':
        asked.push({ name, at })
        return
      case 'permission_resolved':
        asked = without(asked, (each) => each.name === name)
    }
  })
  if (!complete) return null
  return {
    openSince, lastAt, asksSince: asked[0]?.at, question: pending.some((name) => QUESTIONS.includes(name)),
    doing: pending.length ? DOING[pending.at(-1)!] ?? 'tool' : 'thinking', toolsUsed: [...toolsUsed], tools,
  }
}

export interface Conversation {
  prompts: { content: string; model?: string; timestamp: string }[]
  files: string[]
  filesAt?: string
  /** How many tokens the context held, each time that changed. */
  samples: { timestamp: string; tokens: number }[]
  compactions: { timestamp: string; before: number; after: number; forced: boolean; summary?: string }[]
}

/** What updates.jsonl says was asked and changed, without what a fork copied. Null when the read failed part-way. */
export async function readUpdates(file: string, readLines: ForEachLine, forkedAt?: string): Promise<Conversation | null> {
  const from = forkedAt ? Date.parse(forkedAt) : -Infinity
  const files = new Set<string>()
  const found: Conversation = { prompts: [], files: [], samples: [], compactions: [] }
  /** Which files a tool would change, until it says that it did. */
  const changes = new Map<unknown, string[]>()
  let promptIndex: unknown
  let automatic = false

  const complete = await readLines(file, (line) => {
    const { update: given, _meta: about } = object(parsed(line).params)
    const update = object(given)
    const meta = object(about)
    const at = isoTime(meta.agentTimestampMs)
    if (!at || Date.parse(at) <= from) return
    const hold = (tokens: number) => { if (tokens && tokens !== found.samples.at(-1)?.tokens) found.samples.push({ timestamp: at, tokens }) }
    hold(count(meta.totalTokens))

    switch (update.sessionUpdate) {
      case 'user_message_chunk': {
        const { modelId, promptIndex: index, syntheticPrompt } = object(update._meta)
        const part = object(update.content).text
        // Grok tells itself things this way too, such as that a subagent is done.
        if (syntheticPrompt || typeof part !== 'string' || !part) return
        const last = found.prompts.at(-1)
        if (last && index !== undefined && index === promptIndex) last.content += part
        else found.prompts.push({ content: part, model: text(modelId), timestamp: at })
        promptIndex = index
        return
      }
      case 'agent_message_chunk':
        // What is asked after an answer is another prompt, even with the same number, as after going back.
        promptIndex = undefined
        return
      case 'tool_call':
      case 'tool_call_update': {
        const paths = list(update.content).map(object).filter((part) => part.type === 'diff').map((part) => text(part.path)).filter((each) => each !== undefined)
        if (paths.length) changes.set(update.toolCallId, paths)
        if (update.status !== 'completed' && update.status !== 'failed') return
        for (const each of update.status === 'completed' ? changes.get(update.toolCallId) ?? [] : []) {
          files.add(each)
          found.filesAt = at
        }
        changes.delete(update.toolCallId)
        return
      }
      case 'auto_compact_started':
        automatic = true
        return
      case 'auto_compact_failed':
      case 'auto_compact_cancelled':
        automatic = false
        return
      case 'auto_compact_completed': {
        const after = count(update.tokens_after)
        found.compactions.push({ timestamp: at, before: count(update.tokens_before) || (found.samples.at(-1)?.tokens ?? 0), after, forced: !automatic, summary: text(update.summary_preview)?.slice(0, 240) })
        automatic = false
        hold(after)
      }
    }
  })
  return complete ? { ...found, files: [...files] } : null
}

export interface Used { usage?: SessionUsage; daily: NonNullable<SessionRecord['daily']> }

interface Sum { input: number; output: number; cached: number; written: number; ticks: number; partial: boolean }
const sumOf = (value: unknown): Sum => {
  const data = object(value)
  return { input: count(data.inputTokens), output: count(data.outputTokens), cached: count(data.cachedReadTokens), written: count(data.cacheCreationTokens), ticks: count(data.costUsdTicks), partial: data.costIsPartial === true }
}
const less = (sum: Sum, copied: Sum): Sum => {
  const left = (kind: 'input' | 'output' | 'cached' | 'written' | 'ticks') => Math.max(0, sum[kind] - copied[kind])
  return { input: left('input'), output: left('output'), cached: left('cached'), written: left('written'), ticks: left('ticks'), partial: sum.partial }
}
/** Grok counts a dollar as 10,000,000,000 ticks. */
const costOf = ({ ticks, partial }: Sum) => (ticks && !partial ? ticks / 1e10 : undefined)
// Grok's input includes the cache. The contract wants them apart.
const tokensOf = ({ input, output, cached, written }: Sum) =>
  ({ inputTokens: Math.max(0, input - cached - written), outputTokens: output, cacheReadTokens: cached, cacheCreationTokens: written })

/** What usage.json says, which holds the subagents' tokens too. A fork's begins with a copy of the other session's, and that isn't counted. */
export function readUsage(content: string, forkedAt?: string): Used {
  const data = parsed(content)
  const turns = list(data.turns).map(object).map((turn) => ({ turn, at: isoTime(turn.endedAt) }))
  const isCopied = (at?: string) => Boolean(forkedAt && at && at <= forkedAt)
  const copied = turns.filter(({ at }) => isCopied(at))
  const own = (pick: (from: Json) => unknown) => copied.reduce((sum, { turn }) => less(sum, sumOf(pick(turn))), sumOf(pick(object(data.session))))

  const byModel = Object.keys(object(object(data.session).modelUsage))
    .map((model) => ({ model, sum: own((from) => object(from.modelUsage)[model]) }))
    .filter(({ sum }) => sum.input || sum.output)
    .map(({ model, sum }) => ({ model, costUSD: costOf(sum), ...tokensOf(sum) }))
    .sort((a, b) => b.outputTokens - a.outputTokens)
  const all = own((from) => from)

  const days = new Map<string, { inputTokens: number; outputTokens: number }>()
  for (const { turn, at } of turns) {
    if (!at || isCopied(at)) continue
    const { input, output } = sumOf(turn)
    const day = days.get(localDay(at)) ?? { inputTokens: 0, outputTokens: 0 }
    days.set(localDay(at), { inputTokens: day.inputTokens + input, outputTokens: day.outputTokens + output })
  }
  return {
    usage: all.input || all.output ? { totalCostUSD: costOf(all), ...tokensOf(all), byModel } : undefined,
    daily: [...days].map(([date, tokens]) => ({ date, ...tokens })).sort((a, b) => a.date.localeCompare(b.date)),
  }
}

/** How full the context is now, from signals.json. */
export function readSignals(content: string): { held: number; window?: number } {
  const data = parsed(content)
  return { held: count(data.contextTokensUsed), window: count(data.contextWindowTokens) || undefined }
}

export interface Subagent { id: string; type: string; task?: string; model?: string; running: boolean; startedAt: string; lastAt: string; toolCalls: number }

/** What a subagent's meta.json says. */
export function readSubagent(content: string): Subagent | undefined {
  const data = parsed(content)
  const id = text(data.subagent_id)
  const startedAt = isoTime(data.started_at)
  if (!id || !startedAt) return undefined
  return {
    id, type: text(data.subagent_type) ?? 'agent', task: text(data.description), model: text(data.effective_model_id), running: data.status === 'running',
    startedAt, lastAt: isoTime(data.completed_at) ?? startedAt, toolCalls: count(data.tool_calls),
  }
}

export interface Open { id: string; pid: number; at: number }

/** The sessions that active_sessions.json lists as open. A crash leaves one behind. */
export function readOpen(content: string): Open[] {
  let data: unknown
  try { data = JSON.parse(content) } catch { return [] }
  return list(data).map(object).flatMap(({ session_id: id, pid, opened_at: at }) => {
    const opened = Date.parse(isoTime(at) ?? '')
    return text(id) && typeof pid === 'number' && Number.isInteger(pid) && pid > 0 && !Number.isNaN(opened) ? [{ id: id as string, pid, at: opened }] : []
  })
}
