import path from 'node:path'

/** Invented sessions in the two forms that OpenCode writes, for tests only. */
export const ID = 'ses_invented0000000000000001'
export const OTHER = 'ses_invented0000000000000002'
export const THIRD = 'ses_invented0000000000000003'

export const at = (seconds: number) => new Date(Date.UTC(2026, 11, 20, 12) + seconds * 1000).toISOString()
const ms = (seconds: number) => Date.parse(at(seconds))

const SHARED = `id text PRIMARY KEY, project_id text NOT NULL, parent_id text, directory text NOT NULL, title text, version text NOT NULL, agent text,
  cost real DEFAULT 0 NOT NULL, tokens_input integer DEFAULT 0 NOT NULL, tokens_output integer DEFAULT 0 NOT NULL, tokens_reasoning integer DEFAULT 0 NOT NULL,
  tokens_cache_read integer DEFAULT 0 NOT NULL, tokens_cache_write integer DEFAULT 0 NOT NULL,
  time_created integer NOT NULL, time_updated integer NOT NULL, time_archived integer`
const TABLES = {
  1: `CREATE TABLE session (${SHARED});
    CREATE TABLE message (id text PRIMARY KEY, session_id text NOT NULL, time_created integer NOT NULL, time_updated integer NOT NULL, data text NOT NULL);
    CREATE TABLE part (id text PRIMARY KEY, message_id text NOT NULL, session_id text NOT NULL, time_created integer NOT NULL, time_updated integer NOT NULL, data text NOT NULL);`,
  2: `CREATE TABLE session_v2 (${SHARED}, fork_session_id text, time_busy integer, time_idle integer);
    CREATE TABLE session_message (id text PRIMARY KEY, session_id text NOT NULL, type text NOT NULL, seq integer NOT NULL, time_created integer NOT NULL, time_updated integer NOT NULL, data text NOT NULL);
    CREATE TABLE session_part (message_id text NOT NULL, session_id text NOT NULL, ordinal integer NOT NULL, type text NOT NULL, call_id text, time_created integer NOT NULL, time_updated integer NOT NULL, data text NOT NULL, PRIMARY KEY (message_id, ordinal));`,
}

interface Begun { parent?: string; title?: string; folder?: string; created?: number; agent?: string; archived?: number; version?: string }
/** `done: false` is an answer, or a tool, that is still going. */
interface Reply { model?: string; input?: number; output?: number; reasoning?: number; read?: number; written?: number; cost?: number; done?: boolean; finish?: string; error?: boolean; tools?: Tool[] }
export interface Tool { name: string; input?: object; status?: 'running' | 'completed' | 'error'; metadata?: object }

export type Version = 1 | 2

/** Writes a database as OpenCode does. Whatever is written later comes later in the session. */
export function writer(dir: string, version: Version, { name = 'opencode.db', inline = false } = {}) {
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite')
  const db = new DatabaseSync(path.join(dir, name))
  // Each row would wait for the disk, which takes seconds a test on GitHub's Windows.
  db.exec('PRAGMA synchronous = OFF')
  db.exec(TABLES[version])
  const sessions = version === 2 ? 'session_v2' : 'session'
  let count = 0
  const insert = (table: string, row: Record<string, string | number | null>) =>
    db.prepare(`INSERT INTO ${table} (${Object.keys(row).join()}) VALUES (${Object.keys(row).map(() => '?').join()})`).run(...Object.values(row))
  const set = (id: string, what: string, ...values: (string | number | null)[]) => db.prepare(`UPDATE ${sessions} SET ${what} WHERE id = ?`).run(...values, id)
  const message = (session: string, type: string, seconds: number, data: object) => {
    const id = `msg_${String(++count).padStart(6, '0')}`
    const times = { time_created: ms(seconds), time_updated: ms(seconds) }
    if (version === 2) insert('session_message', { id, session_id: session, type, seq: count, ...times, data: JSON.stringify(data) })
    else insert('message', { id, session_id: session, ...times, data: JSON.stringify(data) })
    set(session, 'time_updated = max(time_updated, ?)', ms(seconds))
    return id
  }
  const part = (session: string, messageId: string, seconds: number, data: object) =>
    insert('part', { id: `prt_${String(++count).padStart(6, '0')}`, message_id: messageId, session_id: session, time_created: ms(seconds), time_updated: ms(seconds), data: JSON.stringify(data) })

  const api = {
    db,
    close: () => { if (db.isOpen) db.close() },
    begin(id: string, { parent, title = 'Cart fixes', folder = '/home/dev/shop', created = 0, agent = 'build', archived, version: program = version === 2 ? '2.7.0' : '1.19.6' }: Begun = {}) {
      insert(sessions, { id, project_id: 'p', parent_id: parent ?? null, directory: folder, title, version: program, agent, time_created: ms(created), time_updated: ms(created), time_archived: archived === undefined ? null : ms(archived) })
      return api
    },
    ask(id: string, seconds: number, text: string) {
      if (version === 2) {
        message(id, 'user', seconds, { text, time: { created: ms(seconds) }, files: [], agents: [] })
        return api
      }
      const own = message(id, 'user', seconds, { role: 'user', time: { created: ms(seconds) }, model: { providerID: 'acme', modelID: 'acme-9' }, summary: { diffs: [] } })
      part(id, own, seconds, { type: 'text', text })
      part(id, own, seconds, { type: 'text', text: 'What OpenCode adds.', synthetic: true })
      return api
    },
    answer(id: string, seconds: number, { model = 'acme-9', input = 0, output = 0, reasoning = 0, read = 0, written = 0, cost = 0, done = true, finish = 'stop', error = false, tools = [] }: Reply = {}) {
      const tokens = { input, output, reasoning, cache: { read, write: written } }
      const time = { created: ms(seconds), ...(done ? { completed: ms(seconds) } : {}) }
      const end = { ...(done ? { finish, cost, tokens } : {}), ...(error ? { error: { name: 'Aborted' } } : {}) }
      if (version === 1) {
        const own = message(id, 'assistant', seconds, { role: 'assistant', modelID: model, providerID: 'acme', time, cost, tokens, ...end })
        for (const { name: tool, input: given = {}, status = 'completed', metadata = {} } of tools)
          part(id, own, seconds, { type: 'tool', tool, callID: 'c', state: { status, input: given, output: 'x', metadata, time: { start: ms(seconds), ...(status === 'running' ? {} : { end: ms(seconds) }) } } })
      } else {
        const parts = tools.map(({ name: tool, input: given = {}, status = 'completed', metadata = {} }) =>
          ({ type: 'tool', id: 'c', name: tool, state: { status, input: given, content: [], metadata }, time: { created: ms(seconds), ran: ms(seconds), ...(status === 'running' ? {} : { completed: ms(seconds) }) } }))
        const own = message(id, 'assistant', seconds, { time, agent: 'build', model: { id: model, providerID: 'acme' }, content: inline ? parts : [], ...end })
        if (!inline) parts.forEach((each, ordinal) => insert('session_part', { message_id: own, session_id: id, ordinal, type: 'tool', call_id: 'c', time_created: ms(seconds), time_updated: ms(seconds), data: JSON.stringify(each) }))
      }
      set(id, 'cost = cost + ?, tokens_input = tokens_input + ?, tokens_output = tokens_output + ?, tokens_reasoning = tokens_reasoning + ?, tokens_cache_read = tokens_cache_read + ?, tokens_cache_write = tokens_cache_write + ?',
        cost, input, output, reasoning, read, written)
      return api
    },
    compact(id: string, seconds: number, { summary = 'Shop work so far.', auto = true } = {}) {
      if (version === 2) message(id, 'compaction', seconds, { status: 'completed', reason: auto ? 'auto' : 'manual', summary, time: { created: ms(seconds) } })
      else {
        const request = message(id, 'user', seconds, { role: 'user', time: { created: ms(seconds) } })
        part(id, request, seconds, { type: 'compaction', auto })
        const own = message(id, 'assistant', seconds, { role: 'assistant', parentID: request, summary: true, modelID: 'acme-9', time: { created: ms(seconds), completed: ms(seconds) }, finish: 'stop', cost: 0, tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } } })
        part(id, own, seconds, { type: 'text', text: summary })
      }
      return api
    },
    /** When the turn began, and when it ended. Version 1 doesn't write this down. */
    busy(id: string, from: number, until?: number) {
      if (version === 2) set(id, 'time_busy = ?, time_idle = ?', ms(from), until === undefined ? null : ms(until))
      return api
    },
  }
  return api
}
