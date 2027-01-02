import fs from 'node:fs'
import path from 'node:path'

/** Invented sessions in the form that Codex writes, for tests only. */
export const ID = '01990000-0000-7000-8000-000000000001'
export const OTHER = '01990000-0000-7000-8000-000000000002'
export const THIRD = '01990000-0000-7000-8000-000000000003'

export type Line = { timestamp: string; type: string; payload: object }
export const at = (seconds: number) => new Date(Date.UTC(2026, 11, 20, 12) + seconds * 1000).toISOString()
const line = (seconds: number, type: string, payload: object): Line => ({ timestamp: at(seconds), type, payload })

export const begun = (id = ID, over: object = {}) => line(0, 'session_meta', {
  id, session_id: id, timestamp: at(0), cwd: '/home/dev/shop', originator: 'codex-tui', cli_version: '0.180.0', source: 'cli', model_provider: 'openai',
  git: { commit_hash: 'abc', branch: 'feature/cart', repository_url: 'https://user:secret@github.com/acme/shop.git' }, ...over,
})
export const event = (seconds: number, type: string, more: object = {}) => line(seconds, 'event_msg', { type, ...more })
export const item = (seconds: number, type: string, more: object = {}) => line(seconds, 'response_item', { type, ...more })
export const done = (seconds: number, type: string, more: object = {}) => event(seconds, 'item_completed', { item: { type, id: `i${seconds}`, ...more } })
export const turn = (seconds: number, model = 'gpt-9-codex', cwd = '/home/dev/shop') => [
  event(seconds, 'task_started', { turn_id: `t${seconds}`, model_context_window: 200_000 }),
  line(seconds, 'turn_context', { cwd, model, approval_policy: 'on-request' }),
]
export const asked = (seconds: number, message: string) => event(seconds, 'user_message', { message })
export const call = (seconds: number, name: string, id = `c${seconds}`, more: object = {}) => item(seconds, 'function_call', { name, call_id: id, arguments: '{}', ...more })
export const answer = (seconds: number, id: string) => item(seconds, 'function_call_output', { call_id: id, output: 'ok' })
const tokens = ([input, cached, output]: number[]) => ({ input_tokens: input, cached_input_tokens: cached, output_tokens: output, reasoning_output_tokens: 0, total_tokens: input + output })
/** How many tokens the last request took, and all of them together: input with the cached ones, cached, output. */
export const counted = (seconds: number, last: number[], total: number[]) => event(seconds, 'token_count', {
  info: { last_token_usage: tokens(last), total_token_usage: tokens(total), model_context_window: 200_000 },
})
export const used = (seconds: number, usage: number[], model = 'gpt-9-codex', id = ID) => line(seconds, 'token_usage_record', { thread_id: id, model, usage: tokens(usage) })
export const compacted = (seconds: number) => line(seconds, 'compacted', { message: 'Shop work so far.' })

/** Writes a session where Codex would, and gives the file's path. */
export function write(dir: string, lines: object[], { id = ID, rollout = '', folder = 'sessions/2026/12/20', time = '2026-12-20T12-00-00' } = {}): string {
  const file = path.join(dir, folder, `rollout-${time}-${id}${rollout}.jsonl`)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, `${lines.map((each) => JSON.stringify(each)).join('\n')}\n`)
  return file
}
