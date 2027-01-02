import fs from 'node:fs'
import path from 'node:path'

/** Invented sessions in the form that Pi writes, for tests only. */
export const ID = '01990000-0000-7000-8000-000000000001'
export const OTHER = '01990000-0000-7000-8000-000000000002'

export const at = (seconds: number) => new Date(Date.UTC(2026, 11, 20, 12) + seconds * 1000).toISOString()

export const begun = (over: object = {}) => ({ type: 'session', version: 3, id: ID, timestamp: at(0), cwd: '/home/dev/shop', ...over })
export const entry = (seconds: number, type: string, more: object = {}) => ({ type, id: `e${seconds}`, parentId: null, timestamp: at(seconds), ...more })
const message = (seconds: number, role: string, more: object) => entry(seconds, 'message', { message: { role, timestamp: Date.parse(at(seconds)), ...more } })
export const asked = (seconds: number, text: string) => message(seconds, 'user', { content: [{ type: 'text', text }] })

interface Numbers { input?: number; output?: number; read?: number; written?: number; cost?: number }
export const usage = ({ input = 0, output = 0, read = 0, written = 0, cost = 0 }: Numbers = {}) =>
  ({ input, output, cacheRead: read, cacheWrite: written, totalTokens: input + output + read + written, cost: { input: cost, output: 0, cacheRead: 0, cacheWrite: 0, total: cost } })
interface Reply extends Numbers { model?: string; stop?: string; calls?: [name: string, args?: object][] }
/** An answer. The tools it asks for have the ids `<seconds>.<place>`. */
export const answered = (seconds: number, { model = 'acme-9', calls = [], stop = calls.length ? 'toolUse' : 'stop', ...numbers }: Reply = {}) => message(seconds, 'assistant', {
  content: [{ type: 'text', text: 'Well.' }, ...calls.map(([name, args = {}], place) => ({ type: 'toolCall', id: `${seconds}.${place}`, name, arguments: args }))],
  provider: 'acme', model, usage: usage(numbers), stopReason: stop,
})
export const result = (seconds: number, toolCallId: string, isError = false) => message(seconds, 'toolResult', { toolCallId, toolName: 'x', content: [{ type: 'text', text: 'ok' }], isError })

export function write(dir: string, lines: object[], { id = ID, folder = '--home-dev-shop--' } = {}): string {
  const file = path.join(dir, 'sessions', folder, `2026-12-20T12-00-00-000Z_${id}.jsonl`)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, lines.map((line) => `${JSON.stringify(line)}\n`).join(''))
  return file
}
