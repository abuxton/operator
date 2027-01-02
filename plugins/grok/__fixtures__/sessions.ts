import fs from 'node:fs'
import path from 'node:path'

/** Invented sessions in the form that Grok writes, for tests only. */
export const ID = '01990000-0000-7000-8000-000000000001'
export const OTHER = '01990000-0000-7000-8000-000000000002'
export const THIRD = '01990000-0000-7000-8000-000000000003'

export const at = (seconds: number) => new Date(Date.UTC(2026, 11, 20, 12) + seconds * 1000).toISOString()

export const summary = (over: object = {}, id = ID) => ({
  info: { id, cwd: '/home/dev/shop' }, session_summary: 'Cart', generated_title: 'Cart fixes', created_at: at(0), updated_at: at(9), last_active_at: at(9),
  current_model_id: 'grok-9', git_remotes: ['https://user:secret@github.com/acme/shop.git'], head_branch: 'feature/cart', ...over,
})

/** One line of events.jsonl. */
export const event = (seconds: number, type: string, more: object = {}) => ({ ts: at(seconds), type, ...more })
export const began = (seconds: number) => event(seconds, 'turn_started', { model_id: 'grok-9', session_relationship: 'primary' })
export const ended = (seconds: number) => event(seconds, 'turn_ended', { outcome: 'completed' })
export const started = (seconds: number, name: string) => event(seconds, 'tool_started', { tool_name: name })
export const finished = (seconds: number, name: string) => event(seconds, 'tool_completed', { tool_name: name, outcome: 'success' })
export const asks = (seconds: number, name: string) => event(seconds, 'permission_requested', { tool_name: name })
export const answered = (seconds: number, name: string) => event(seconds, 'permission_resolved', { tool_name: name, decision: 'allow', wait_ms: 1 })

/** One line of updates.jsonl. Its own time is when it was written, which a fork sets anew. */
export const update = (seconds: number, sessionUpdate: string, more: object = {}, { total, written = seconds }: { total?: number; written?: number } = {}) => ({
  timestamp: Math.floor(Date.parse(at(written)) / 1000), method: 'session/update',
  params: { update: { sessionUpdate, ...more }, _meta: { agentTimestampMs: Date.parse(at(seconds)), ...(total ? { totalTokens: total } : {}) } },
})
export const said = (seconds: number, text: string, index = 0, meta: object = {}) =>
  update(seconds, 'user_message_chunk', { content: { type: 'text', text }, _meta: { modelId: 'grok-9', promptIndex: index, ...meta } })
export const replied = (seconds: number, total: number) => update(seconds, 'agent_message_chunk', { content: { type: 'text', text: 'Done.' } }, { total })
/** A change to a file: the change itself, and then how it ended. */
export const edited = (seconds: number, file: string, status = 'completed', id = `e${seconds}`) => [
  update(seconds, 'tool_call_update', { toolCallId: id, kind: 'edit', content: [{ type: 'diff', path: file, oldText: '', newText: 'x' }] }),
  update(seconds, 'tool_call_update', { toolCallId: id, status, content: [] }),
]

interface Numbers { input: number; cached?: number; output: number; model?: string; ticks?: number }
const tokens = ({ input, cached = 0, output, ticks }: Numbers) =>
  ({ inputTokens: input, outputTokens: output, cachedReadTokens: cached, cacheCreationTokens: 0, reasoningTokens: 0, ...(ticks ? { costUsdTicks: ticks } : {}) })
const both = (numbers: Numbers[]) => {
  const sum = (of: (each: Numbers) => number) => numbers.reduce((total, each) => total + of(each), 0)
  const add = (some: Numbers[]): Numbers => ({ input: some.reduce((n, each) => n + each.input, 0), cached: some.reduce((n, each) => n + (each.cached ?? 0), 0), output: some.reduce((n, each) => n + each.output, 0), ticks: some.reduce((n, each) => n + (each.ticks ?? 0), 0) })
  const names = [...new Set(numbers.map(({ model = 'grok-9' }) => model))]
  return {
    ...tokens({ input: sum(({ input }) => input), cached: sum(({ cached = 0 }) => cached), output: sum(({ output }) => output), ticks: sum(({ ticks = 0 }) => ticks) }),
    modelUsage: Object.fromEntries(names.map((name) => [name, tokens(add(numbers.filter(({ model = 'grok-9' }) => model === name)))])),
  }
}
/** usage.json: what each turn took, and all of them together. */
export const usage = (...turns: ({ ended: number } & Numbers)[]) => ({
  session: both(turns), turns: turns.map((turn, n) => ({ turnNumber: n + 1, endedAt: at(turn.ended).replace('Z', '123456+00:00'), ...both([turn]) })),
})

interface Files { summary?: object; events?: object[]; updates?: object[]; usage?: object; signals?: object; subagents?: Record<string, object> }
/** Writes a session where Grok would, and gives its folder. */
export function write(dir: string, files: Files = {}, { id = ID, folder = '%2Fhome%2Fdev%2Fshop' } = {}): string {
  const to = path.join(dir, 'sessions', folder, id)
  fs.mkdirSync(to, { recursive: true })
  const json = (name: string, value?: object) => { if (value) fs.writeFileSync(path.join(to, name), JSON.stringify(value)) }
  const lines = (name: string, value?: object[]) => { if (value) fs.writeFileSync(path.join(to, name), value.map((each) => `${JSON.stringify(each)}\n`).join('')) }
  json('summary.json', files.summary ?? summary({}, id))
  lines('events.jsonl', files.events ?? [began(1), ended(9)])
  lines('updates.jsonl', files.updates ?? [said(1, 'Fix the cart'), replied(8, 5000)])
  json('usage.json', files.usage)
  json('signals.json', files.signals)
  for (const [child, meta] of Object.entries(files.subagents ?? {})) {
    fs.mkdirSync(path.join(to, 'subagents', child), { recursive: true })
    fs.writeFileSync(path.join(to, 'subagents', child, 'meta.json'), JSON.stringify(meta))
  }
  return to
}
/** The list of open sessions. */
export const open = (dir: string, entries: { session_id?: string; pid: number; opened_at?: string }[]) =>
  fs.writeFileSync(path.join(dir, 'active_sessions.json'), JSON.stringify(entries.map((each) => ({ session_id: ID, cwd: '/home/dev/shop', opened_at: at(0), ...each }))))
