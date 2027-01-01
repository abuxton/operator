// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
//
// Copilot writes what happens in a session to session-state/<id>/events.jsonl. The current format is
// described by schemas/session-events.schema.json inside the @github/copilot-<platform> package
// (read at 1.0.129), and by the types in @github/copilot-sdk (read at 1.0.34), but older sessions differ, so every field is checked before use.
import type { SessionDetail, SessionRecord, SessionUsage } from '../../../core/contract'
import { forEachLine, type ForEachLine } from './files'

type ModelUsage = SessionUsage['byModel'][number]
type Prompt = SessionDetail['userMessages'][number]
type Subagent = NonNullable<SessionDetail['subagents']>[number]
interface Uses { count: number; lastAt?: string }

/** How full the context was at one moment, and the size Copilot gave for the window. */
export interface Sample { timestamp: string; tokens: number; limit?: number }

export interface Compaction {
  timestamp: string
  /** Tokens in the context just before. */
  before: number
  forced: boolean
  limit?: number
  messagesReplaced?: number
  tokensSaved?: number
  summary?: string
}

export interface ParsedEvents {
  startedAt?: string
  version?: string
  /** What the person wrote, without what Copilot adds itself. */
  prompts: Prompt[]
  toolsUsed: string[]
  agentTypes: string[]
  /** Every model that answered in the main conversation, in first-use order. */
  models: string[]
  compactionModel?: string
  lastModel?: string
  selectedModel?: string
  samples: Sample[]
  compactions: Compaction[]
  /** Copilot's own estimate of the context as it closed. */
  shutdown?: { timestamp: string; tokens: number; model?: string }
  /** Tokens taken by the instructions and the tools, before anything was said. */
  baseline?: number
  /** Tokens of every request, a subagent's too. Undefined when Copilot wrote none down. */
  usage?: SessionUsage
  /** The same per local day. Input includes what was read from and written to the cache. */
  daily?: SessionRecord['daily']
  files: string[]
  activity: { tools: Uses; files: Uses; skills: (Uses & { name: string })[] }
  subagents: (Subagent & { running: boolean; lastAt?: string })[]
  /** Whose turn it was when the file ended. Undefined when Copilot wrote no turns down. */
  turn?: SessionRecord['turn']
  /** What it was doing then, if it was working. */
  doing?: Doing
}

type Doing = NonNullable<SessionRecord['doing']>
type Json = Record<string, unknown>

const INTERESTING = [
  'session.start', 'user.message', 'assistant.message', 'tool.execution_start', 'tool.execution_complete', 'session.usage_record',
  'session.compaction_start', 'session.compaction_complete', 'session.shutdown', 'skill.invoked',
  'assistant.turn_start', 'assistant.turn_end', 'abort', 'permission.requested', 'permission.completed', 'session.resume',
  'subagent.started', 'subagent.completed', 'subagent.failed',
].map((type) => `"${type}"`)
const EDITING_TOOLS = new Set(['create', 'edit'])
/** These wait for the person. The events about the questions themselves aren't saved. */
const ASKING_TOOLS = new Set(['ask_user', 'exit_plan_mode'])
const DOING: Record<string, Doing> = {
  create: 'editing', edit: 'editing', apply_patch: 'editing', view: 'reading', grep: 'reading', rg: 'reading', glob: 'reading', web_fetch: 'reading', web_search: 'reading',
  bash: 'running', read_bash: 'running', write_bash: 'running', powershell: 'running', read_powershell: 'running', write_powershell: 'running', task: 'helpers', read_agent: 'helpers',
}
/** Messages with these sources are put in by Copilot, not written by the person. */
const HIDDEN_SOURCE = /^(skill-|agent-|memory$)/

const object = (value: unknown): Json => (value && typeof value === 'object' && !Array.isArray(value) ? value as Json : {})
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const text = (value: unknown): string | undefined => (typeof value === 'string' && value.trim() ? value : undefined)
const positive = (value: unknown): number | undefined =>
  (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : undefined)
const isoTime = (value: unknown): string | undefined => {
  const time = typeof value === 'string' ? Date.parse(value) : NaN
  return Number.isNaN(time) ? undefined : new Date(time).toISOString()
}

function localDay(iso: string): string {
  const date = new Date(iso)
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
}

/** The overview of a compaction's summary, or its start, in one short paragraph. */
function extractOverview(summary?: string): string | undefined {
  if (!summary) return undefined
  const found = /<overview>\s*([\s\S]*?)\s*<\/overview>/i.exec(summary)
  const short = (found ? found[1] : summary).replace(/\s+/g, ' ').trim()
  return short.length > 240 ? `${short.slice(0, 237)}…` : short || undefined
}

/** Reads a session's events in one pass. Null if the read failed part-way, so that nobody keeps half a result. */
export async function parseEvents(file: string, readLines: ForEachLine = forEachLine): Promise<ParsedEvents | null> {
  const parsed: ParsedEvents = {
    prompts: [], toolsUsed: [], agentTypes: [], models: [], samples: [], compactions: [], files: [],
    activity: { tools: { count: 0 }, files: { count: 0 }, skills: [] }, subagents: [],
  }
  const tools = new Set<string>()
  const agentTypes = new Set<string>()
  const models = new Set<string>()
  const files = new Set<string>()
  const skills = new Map<string, Uses>()
  const subagents = new Map<string, ParsedEvents['subagents'][number]>()
  /** What each task tool call was asked to do. */
  const tasks = new Map<string, string>()
  const usedBy = new Map<string, ModelUsage>()
  const days = new Map<string, { inputTokens: number; outputTokens: number }>()
  /** The requests counted so far, by Copilot's own numbering. */
  const counted = new Set<string>()
  /** Tools that haven't answered yet, by call, and permissions that nobody has given or refused yet. */
  const pending = new Map<string, string>()
  const asked = new Set<unknown>()
  let turns = false
  let working = false
  const turnIs = (now: 'on' | 'over') => {
    working = now === 'on'
    if (working) return
    pending.clear()
    asked.clear()
  }
  let unanswered: Prompt[] = []
  let compactionStarted: string | undefined
  let limit: number | undefined

  const answeredBy = (model?: string) => {
    if (!model) return
    models.add(model)
    parsed.lastModel = model
    for (const prompt of unanswered) prompt.model = model
    unanswered = []
  }
  const changed = (name: unknown, at?: string) => {
    if (!text(name)) return
    files.add(name as string)
    parsed.activity.files.lastAt = at ?? parsed.activity.files.lastAt
  }
  const countUsage = (usage: Json, day?: string) => {
    const { sourceSessionId, sequence } = object(usage.accounting)
    if (sequence !== undefined) {
      // A checkpoint can repeat what is in the file already.
      const request = `${sourceSessionId} ${sequence}`
      if (counted.has(request)) return
      counted.add(request)
    }
    const [input, output, read, written] = [usage.inputTokens, usage.outputTokens, usage.cacheReadTokens, usage.cacheWriteTokens]
      .map((tokens) => positive(tokens) ?? 0)
    if (!input && !output) return
    const model = text(usage.model) ?? 'unknown'
    const sum = usedBy.get(model) ?? { model, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheCreationTokens: 0 }
    usedBy.set(model, sum)
    // Copilot's input includes the cache. The contract wants them apart.
    sum.inputTokens += Math.max(0, input - read - written)
    sum.outputTokens += output
    sum.cacheReadTokens += read
    sum.cacheCreationTokens += written
    if (!day) return
    const before = days.get(day) ?? { inputTokens: 0, outputTokens: 0 }
    days.set(day, { inputTokens: before.inputTokens + input, outputTokens: before.outputTokens + output })
  }
  const setBaseline = ({ systemTokens, toolDefinitionsTokens }: Json) => {
    if (typeof systemTokens === 'number' && typeof toolDefinitionsTokens === 'number') {
      parsed.baseline ??= positive(systemTokens + toolDefinitionsTokens)
    }
  }
  const subagentOf = (key: string) => {
    let found = subagents.get(key)
    if (!found) {
      found = { agentId: key, type: 'unknown', peakTokens: 0, outputTokens: 0, toolCalls: 0, running: false }
      subagents.set(key, found)
    }
    return found
  }

  const complete = await readLines(file, (line) => {
    if (!INTERESTING.some((type) => line.includes(type))) return
    let event: Json
    try {
      event = object(JSON.parse(line))
    } catch {
      return
    }
    const data = object(event.data)
    const at = isoTime(event.timestamp)
    if (at && (!parsed.startedAt || at < parsed.startedAt)) parsed.startedAt = at
    const timestamp = at ?? parsed.startedAt ?? ''
    // Subagents write into the same file. Older versions named only the tool call that started them.
    const owner = text(event.agentId) ?? text(data.parentToolCallId)

    switch (event.type) {
      case 'session.start':
        parsed.version = text(data.copilotVersion) ?? parsed.version
        parsed.selectedModel = text(data.selectedModel) ?? parsed.selectedModel
        return

      case 'user.message': {
        const content = text(data.content) ?? text(data.message)
        const hidden = data.isAutopilotContinuation === true || HIDDEN_SOURCE.test(text(data.source) ?? '')
        if (owner || hidden || !content || content.trimStart().startsWith('<skill-context')) return
        const prompt: Prompt = { content, timestamp: at }
        turnIs('over')
        turnIs('on')
        parsed.prompts.push(prompt)
        unanswered.push(prompt)
        return
      }

      case 'assistant.turn_start':
      case 'assistant.turn_end':
        if (owner) return
        turns = true
        turnIs(event.type === 'assistant.turn_start' ? 'on' : 'over')
        return

      case 'abort':
      case 'session.resume':
        if (!owner) turnIs('over')
        return

      // A subagent's permissions need the person just as much.
      case 'permission.requested':
        if (data.resolvedByHook !== true) asked.add(data.requestId)
        return

      case 'permission.completed':
        asked.delete(data.requestId)
        return

      case 'assistant.message':
        if (owner) subagentOf(owner).outputTokens += positive(data.outputTokens) ?? 0
        else answeredBy(text(data.model))
        return

      case 'tool.execution_start': {
        const tool = text(data.toolName)
        if (!tool) return
        const args = object(data.arguments)
        if (EDITING_TOOLS.has(tool)) changed(args.path, at)
        if (owner) {
          const subagent = subagentOf(owner)
          subagent.toolCalls++
          subagent.lastAt = at ?? subagent.lastAt
          return
        }
        tools.add(tool)
        parsed.activity.tools.count++
        parsed.activity.tools.lastAt = at ?? parsed.activity.tools.lastAt
        const type = text(args.agent_type)
        if (type) agentTypes.add(type)
        const call = text(data.toolCallId)
        if (call) pending.set(call, tool)
        const description = text(args.description)
        if (type && call && description) tasks.set(call, description)
        return
      }

      case 'tool.execution_complete': {
        for (const edit of list(data.fileEdits)) changed(object(edit).path, at)
        if (owner) return
        pending.delete(text(data.toolCallId) ?? '')
        answeredBy(text(data.model))
        const metrics = object(object(data.toolTelemetry).metrics)
        limit = positive(metrics.context_token_limit) ?? limit
        const tokens = positive(metrics.context_current_tokens)
        if (tokens) parsed.samples.push({ timestamp, tokens, limit })
        return
      }

      // One request to a model. Its input is the whole context it was sent.
      case 'session.usage_record': {
        const usage = object(data.usage)
        const used = isoTime(event.occurredAt) ?? at ?? parsed.startedAt
        countUsage(usage, used && localDay(used))
        const tokens = positive(usage.inputTokens)
        if (!tokens) return
        if (owner) {
          const subagent = subagentOf(owner)
          subagent.peakTokens = Math.max(subagent.peakTokens, tokens)
        } else if (usage.initiator === 'user' || usage.initiator === 'agent') {
          parsed.samples.push({ timestamp, tokens, limit })
        }
        return
      }

      case 'session.compaction_start':
        if (owner) return
        compactionStarted = timestamp
        parsed.compactionModel = text(data.model) ?? parsed.compactionModel
        setBaseline(data)
        return

      case 'session.compaction_complete': {
        if (owner) return
        parsed.compactionModel = text(data.model) ?? parsed.compactionModel
        const before = positive(data.preCompactionTokens)
        if (before && data.success !== false) {
          parsed.compactions.push({
            timestamp: compactionStarted ?? timestamp,
            before,
            forced: data.trigger === 'manual' || text(data.customInstructions) !== undefined,
            limit: positive(data.tokenLimit),
            messagesReplaced: positive(data.messagesRemoved) ?? positive(data.preCompactionMessagesLength),
            tokensSaved: positive(data.tokensRemoved),
            summary: extractOverview(text(data.summaryContent)),
          })
        }
        compactionStarted = undefined
        return
      }

      case 'session.shutdown': {
        setBaseline(data)
        const tokens = positive(data.currentTokens)
        if (tokens) parsed.shutdown = { timestamp, tokens, model: text(data.currentModel) ?? Object.keys(object(data.modelMetrics))[0] }
        for (const name of list(object(data.codeChanges).filesModified)) if (!files.has(name as string)) changed(name, at)
        return
      }

      case 'skill.invoked': {
        const name = text(data.name)?.slice(0, 150)
        if (name && !owner) skills.set(name, { count: (skills.get(name)?.count ?? 0) + 1, lastAt: at })
        return
      }

      case 'subagent.started':
      case 'subagent.completed':
      case 'subagent.failed': {
        const call = text(data.toolCallId)
        const key = owner ?? call
        if (!key) return
        const subagent = subagentOf(key)
        const type = text(data.agentName)
        if (type) agentTypes.add(type)
        subagent.type = type ?? subagent.type
        subagent.description = (call && tasks.get(call)) ?? subagent.description
        subagent.model = text(data.model) ?? subagent.model
        subagent.toolCalls = Math.max(subagent.toolCalls, positive(data.totalToolCalls) ?? 0)
        subagent.running = event.type === 'subagent.started'
        subagent.lastAt = at ?? subagent.lastAt
      }
    }
  })
  if (!complete) return null

  if (turns) {
    const now = [...pending.values()]
    parsed.turn = asked.size || now.some((tool) => ASKING_TOOLS.has(tool)) ? 'waiting' : working ? 'working' : 'ready'
    if (parsed.turn === 'working') parsed.doing = now.length ? DOING[now.at(-1)!] ?? 'tool' : 'thinking'
  }
  parsed.toolsUsed = [...tools]
  parsed.agentTypes = [...agentTypes]
  parsed.models = [...models]
  parsed.files = [...files]
  if (usedBy.size) {
    const byModel = [...usedBy.values()].sort((a, b) => b.outputTokens - a.outputTokens)
    const sum = (part: Exclude<keyof ModelUsage, 'model' | 'costUSD'>) => byModel.reduce((total, model) => total + model[part], 0)
    parsed.usage = {
      inputTokens: sum('inputTokens'), outputTokens: sum('outputTokens'), cacheReadTokens: sum('cacheReadTokens'), cacheCreationTokens: sum('cacheCreationTokens'),
      byModel,
    }
    parsed.daily = [...days].map(([date, tokens]) => ({ date, ...tokens })).sort((a, b) => a.date.localeCompare(b.date))
  }
  parsed.activity.files.count = files.size
  parsed.activity.skills = [...skills].map(([name, uses]) => ({ name, ...uses }))
  parsed.subagents = [...subagents.values()]
  return parsed
}
