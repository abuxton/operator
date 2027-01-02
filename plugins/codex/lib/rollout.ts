// Codex writes each session to sessions/<year>/<month>/<day>/rollout-<time>-<id>.jsonl. The form is in its source,
// codex-rs/protocol/src/protocol.rs and codex-rs/rollout/src/policy.rs (read on 2026-12-28, and tried with 0.180.0).
// There are two: `legacy`, with an event for each thing, and `paginated`, with `item_completed`. Every field is checked before use.
import type { SessionDetail, SessionRecord, SessionUsage } from '../../../core/contract'
import { forEachLine, type ForEachLine } from './files'

type Json = Record<string, unknown>
type Prompt = SessionDetail['userMessages'][number]
type Doing = NonNullable<SessionRecord['doing']>
type ModelUsage = SessionUsage['byModel'][number]
export interface Uses { count: number; lastAt?: string }
export interface Sample { timestamp: string; tokens: number; window?: number }
export interface Compaction { timestamp: string; before: number; window?: number; forced: boolean; summary?: string }

export interface Rollout {
  startedAt: string
  cwd?: string
  repository?: string
  branch?: string
  originator?: string
  source?: string
  version?: string
  /** The session that started this one as a subagent. */
  parentId?: string
  /** Codex runs it for itself or for another session, so it isn't one of the person's. */
  internal: boolean
  agentType?: string
  /** The name that the other agent gave its task. */
  task?: string
  prompts: Prompt[]
  models: string[]
  toolsUsed: string[]
  tools: Uses
  files: string[]
  filesAt?: string
  skills: Record<string, Uses>
  samples: Sample[]
  compactions: Compaction[]
  byModel: ModelUsage[]
  daily: { date: string; inputTokens: number; outputTokens: number }[]
  /** Whose turn it was when the file ended. Undefined when it says nothing of turns. */
  turn?: SessionRecord['turn']
  turnStartedAt?: string
  doing?: Doing
}

const INTERESTING = [
  'session_meta', 'turn_context', 'token_usage_record', 'compacted', 'token_count', 'user_message', 'patch_apply_end', 'mcp_tool_call_end',
  'task_started', 'task_complete', 'turn_started', 'turn_complete', 'turn_aborted', 'thread_settings_applied', 'item_completed',
  'function_call', 'function_call_output', 'custom_tool_call', 'custom_tool_call_output', 'local_shell_call', 'web_search_call',
].map((type) => `"${type}"`)
/** Codex waits for the answer to this one. Its permission prompts aren't written down at all. */
const QUESTION = 'request_user_input'
const DOING: Record<string, Doing> = {
  shell: 'running', shell_command: 'running', exec_command: 'running', write_stdin: 'running', local_shell: 'running', exec: 'running',
  apply_patch: 'editing', view_image: 'reading', read_file: 'reading', list_dir: 'reading', grep_files: 'reading',
  spawn_agent: 'helpers', wait_agent: 'helpers', wait: 'helpers', send_input: 'helpers', send_message: 'helpers', followup_task: 'helpers',
}
/** A fork starts with a copy of the other session, written at once. */
const COPIED_WITHIN = 2000

const object = (value: unknown): Json => (value && typeof value === 'object' && !Array.isArray(value) ? value as Json : {})
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const text = (value: unknown): string | undefined => (typeof value === 'string' && value.trim() ? value : undefined)
const count = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : 0)
const isoTime = (value: unknown): string | undefined => {
  const time = typeof value === 'string' ? Date.parse(value) : NaN
  return Number.isNaN(time) ? undefined : new Date(time).toISOString()
}

function localDay(iso: string): string {
  const date = new Date(iso)
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
}

interface Tokens { input: number; cached: number; written: number; output: number }
const tokensOf = (value: unknown): Tokens => {
  const usage = object(value)
  return { input: count(usage.input_tokens), cached: count(usage.cached_input_tokens), written: count(usage.cache_write_input_tokens), output: count(usage.output_tokens) }
}
const KINDS = ['input', 'cached', 'written', 'output'] as const

/** `owner/name`, and never the address, which can hold a password. */
const repositoryOf = (url?: string) => /[/:]([^/:@\s]+\/[^/:@\s]+?)(?:\.git)?\/?$/.exec(url ?? '')?.[1]
/** An MCP tool is called by a name and its server's, or by both in one. */
const toolName = (namespace: unknown, name: string) => (text(namespace)?.startsWith('mcp__') ? `${(namespace as string).replace(/_+$/, '')}__${name}` : name)

/** Reads a session's file in one pass. Undefined when it isn't in a form we know, and null when the read failed part-way. */
export async function parseRollout(file: string, readLines: ForEachLine = forEachLine): Promise<Rollout | undefined | null> {
  let id: string | undefined
  let parsed: Rollout | undefined
  const models = new Set<string>()
  const toolsUsed = new Set<string>()
  const files = new Set<string>()
  const byModel = new Map<string, ModelUsage>()
  const days = new Map<string, { inputTokens: number; outputTokens: number }>()
  /** Tools that haven't answered yet, by call. */
  const pending = new Map<string, string>()
  let model: string | undefined
  let total: Tokens | undefined
  let hasRecords = false
  /** While a fork's file repeats what the other session did. */
  let copied = false
  /** Since the turn began: whether the person asked something in it, and the compactions so far. */
  let askedNow = false
  let compactedNow: Compaction[] = []

  const use = ({ input, cached, written, output }: Tokens, by: string | undefined, at: string) => {
    if (!input && !output) return
    const name = by ?? 'unknown'
    if (by) models.add(by)
    const sum = byModel.get(name) ?? { model: name, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheCreationTokens: 0 }
    byModel.set(name, sum)
    // Codex's input includes the cache. The contract wants them apart.
    sum.inputTokens += Math.max(0, input - cached - written)
    sum.cacheReadTokens += cached
    sum.cacheCreationTokens += written
    sum.outputTokens += output
    const day = days.get(localDay(at)) ?? { inputTokens: 0, outputTokens: 0 }
    days.set(localDay(at), { inputTokens: day.inputTokens + input, outputTokens: day.outputTokens + output })
  }
  const askedFor = (known: Rollout, content: string | undefined, at: string) => {
    if (copied || !content) return
    askedNow = true
    known.prompts.push({ content, model, timestamp: at })
  }
  const changed = (known: Rollout, changes: unknown, at: string) => {
    for (const name of Object.keys(object(changes))) {
      files.add(name)
      known.filesAt = at
    }
  }
  const turnIs = (known: Rollout, now: 'working' | 'ready', at: string) => {
    known.turn = now
    pending.clear()
    if (now === 'working') known.turnStartedAt = at
    // A turn with a compaction and no question is the person's own /compact.
    else if (!askedNow) for (const each of compactedNow) each.forced = true
    askedNow = false
    compactedNow = []
  }

  const complete = await readLines(file, (line) => {
    if (!INTERESTING.some((type) => line.includes(type))) return
    let entry: Json
    try { entry = object(JSON.parse(line)) } catch { return }
    const data = object(entry.payload)
    const at = isoTime(entry.timestamp) ?? parsed?.startedAt
    if (!at) return

    if (!parsed) {
      id = text(data.id)
      if (entry.type !== 'session_meta' || !id) return
      const git = object(data.git)
      const sub = object(object(data.source).subagent)
      const spawn = object(sub.thread_spawn)
      const parentId = text(data.parent_thread_id) ?? text(spawn.parent_thread_id)
      const source = text(data.source)
      copied = Boolean(text(data.forked_from_id)) && !data.history_base
      parsed = {
        startedAt: isoTime(data.timestamp) ?? at, cwd: text(data.cwd), repository: repositoryOf(text(git.repository_url)), branch: text(git.branch),
        originator: text(data.originator), source, version: text(data.cli_version), parentId, internal: data.source !== undefined && !source,
        agentType: text(data.agent_role) ?? text(spawn.agent_role), task: text(data.agent_path)?.split('/').pop() || undefined,
        prompts: [], models: [], toolsUsed: [], tools: { count: 0 }, files: [], skills: {}, samples: [], compactions: [], byModel: [], daily: [],
      }
      return
    }
    const known = parsed
    if (copied && Date.parse(at) - Date.parse(known.startedAt) > COPIED_WITHIN) copied = false

    switch (entry.type) {
      case 'turn_context':
        model = text(data.model) ?? model
        if (!copied) known.cwd = text(data.cwd) ?? known.cwd
        return

      case 'token_usage_record':
        if (data.thread_id !== id) return
        hasRecords = true
        use(tokensOf(data.usage), text(data.model) ?? model, at)
        return

      case 'compacted': {
        const last = known.samples.at(-1)
        if (copied || !last) return
        const compaction = { timestamp: at, before: last.tokens, window: last.window, forced: false, summary: text(data.message)?.slice(0, 240) }
        known.compactions.push(compaction)
        compactedNow.push(compaction)
        return
      }

      case 'response_item': {
        const call = text(data.call_id)
        if (data.type === 'function_call_output' || data.type === 'custom_tool_call_output') {
          if (call) pending.delete(call)
          return
        }
        const name = data.type === 'local_shell_call' ? 'local_shell' : data.type === 'web_search_call' ? 'web_search'
          : data.type === 'function_call' || data.type === 'custom_tool_call' ? text(data.name) : undefined
        if (!name || copied) return
        toolsUsed.add(toolName(data.namespace, name))
        known.tools = { count: known.tools.count + 1, lastAt: at }
        // A search is written down once it is over.
        if (call && name !== 'web_search') pending.set(call, name)
        return
      }

      case 'event_msg':
        break
      default:
        return
    }

    switch (data.type) {
      case 'task_started':
      case 'turn_started':
        turnIs(known, 'working', at)
        return
      case 'task_complete':
      case 'turn_complete':
      case 'turn_aborted':
        turnIs(known, 'ready', at)
        return
      case 'thread_settings_applied':
        if (data.thread_id === id) copied = false
        return

      case 'token_count': {
        const info = object(data.info)
        if (!data.info) return
        const now = tokensOf(info.total_token_usage)
        const before = total
        total = now
        if (copied) return
        const last = object(info.last_token_usage)
        // Codex repeats the same totals when only its rate limits changed.
        if (before && KINDS.every((kind) => now[kind] === before[kind])) return
        const held = count(last.total_tokens)
        if (held) known.samples.push({ timestamp: at, tokens: held, window: count(info.model_context_window) || undefined })
        if (hasRecords) return
        // The first total in a file can include another one's. It also starts again from nothing when the context overflows.
        const risen = before && KINDS.every((kind) => now[kind] >= before[kind])
        use(risen ? { input: now.input - before.input, cached: now.cached - before.cached, written: now.written - before.written, output: now.output - before.output } : tokensOf(last), model, at)
        return
      }

      case 'user_message':
        askedFor(known, text(data.message), at)
        return
      case 'patch_apply_end':
        if (!copied && data.success !== false) changed(known, data.changes, at)
        return
      case 'mcp_tool_call_end': {
        const { server, tool } = object(data.invocation)
        if (!copied && text(server) && text(tool)) toolsUsed.add(toolName(`mcp__${server}`, tool as string))
        return
      }

      case 'item_completed': {
        const item = object(data.item)
        if (copied) return
        if (item.type === 'UserMessage') {
          const parts = list(item.content).map(object)
          for (const part of parts) {
            const name = part.type === 'skill' && text(part.name)?.slice(0, 150)
            if (name) known.skills[name] = { count: (known.skills[name]?.count ?? 0) + 1, lastAt: at }
          }
          askedFor(known, text(parts.filter((part) => part.type === 'text').map((part) => text(part.text) ?? '').join('\n')), at)
        } else if (item.type === 'FileChange') {
          if (item.status === undefined || item.status === 'completed') changed(known, item.changes, at)
        } else if (item.type === 'McpToolCall' && text(item.server) && text(item.tool)) {
          toolsUsed.add(toolName(`mcp__${item.server}`, item.tool as string))
        }
      }
    }
  })
  if (!complete) return null
  if (!parsed) return undefined

  const waiting = [...pending.values()]
  if (parsed.turn === 'working') {
    if (waiting.includes(QUESTION)) parsed.turn = 'waiting'
    else parsed.doing = waiting.length ? DOING[waiting.at(-1)!] ?? 'tool' : 'thinking'
  }
  for (const prompt of parsed.prompts) if (prompt.model) models.add(prompt.model)
  return {
    ...parsed, models: [...models], toolsUsed: [...toolsUsed], files: [...files], byModel: [...byModel.values()],
    daily: [...days].map(([date, tokens]) => ({ date, ...tokens })),
  }
}
