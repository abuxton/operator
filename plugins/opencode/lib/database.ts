import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import type { DatabaseSync } from 'node:sqlite'
import { activityOf, type Activity } from './activity'
import { VERSION_1, VERSION_2, type MessageRow, type SessionRow, type ToolRow } from './tables'

/** What the list needs of a session. The prompts stay on disk. */
export type Session = Omit<SessionRow, 'busySince'> & Omit<Activity, 'prompts'> & { promptCount: number; lastPrompt?: string }

/** The list is sent to the window whole, so a pasted file must not travel with it. `detail` has every prompt in full. */
const MAX_LAST_PROMPT = 2000
/** A session that changed this recently is read again, in case a part of it changed without a new time. */
const FRESH = 60_000
const TRIES = 3

/** The size and time of a database and of the file with its newest changes. */
async function stampOf(file: string): Promise<string> {
  const stats = await Promise.all([file, `${file}-wal`].map((each) => fs.promises.stat(each).catch(() => undefined)))
  return stats.map((stat) => (stat ? `${stat.size}:${stat.mtimeMs}` : '-')).join(' ')
}

/** Opens a database without changing anything near it. */
function open(file: string): { db: DatabaseSync; shared: boolean } {
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite')
  // Both are there while an OpenCode has it open. Otherwise SQLite would make them, only to read, and leave them behind, so it is told that nothing can change.
  const shared = ['-wal', '-shm'].every((end) => fs.existsSync(file + end))
  return { db: new DatabaseSync(shared ? file : `${pathToFileURL(file).href}?mode=ro&immutable=1`, { readOnly: true }), shared }
}

/** One of OpenCode's databases. Only reads, and reads a session again only when it has changed. */
export class Database {
  private known = new Map<string, { key: string; session?: Session }>()
  private stamp = ''

  constructor(readonly file: string) {}

  /** Its sessions, and the ids of those that couldn't be read. Throws when its form is unknown. */
  async sessions(): Promise<{ sessions: Session[]; failed: string[] }> {
    if (await stampOf(this.file) !== this.stamp) {
      const { value, stamp } = await this.reading((db) => this.readAll(db))
      this.known = value
      this.stamp = stamp
    }
    return {
      sessions: [...this.known.values()].flatMap(({ session }) => session ?? []),
      failed: [...this.known].flatMap(([id, { session }]) => (session ? [] : [id])),
    }
  }

  /** Everything of one session, with its prompts in full. */
  async activity(id: string): Promise<Activity> {
    const { value } = await this.reading(async (db) => {
      const tables = tablesOf(db)
      const row = db.prepare(`SELECT * FROM (${tables.sessions}) WHERE id = ?`).get(id) as unknown as SessionRow
      return read(db, tables, row)
    })
    return value
  }

  /** While nobody had the database open, it was read as one that can't change. If it did change, what was read counts for nothing. */
  private async reading<T>(use: (db: DatabaseSync) => Promise<T>): Promise<{ value: T; stamp: string }> {
    for (let left = TRIES; ; left--) {
      const stamp = await stampOf(this.file)
      const { db, shared } = open(this.file)
      const result = await use(db).then((value) => ({ value }), (error: unknown) => ({ error })).finally(() => db.close())
      if (!shared && left > 1 && await stampOf(this.file) !== stamp) continue
      if ('error' in result) throw result.error
      return { value: result.value, stamp }
    }
  }

  private async readAll(db: DatabaseSync) {
    const tables = tablesOf(db)
    const now = new Map<string, { key: string; session?: Session }>()
    for (const row of db.prepare(tables.sessions).all() as unknown as SessionRow[]) {
      const key = JSON.stringify(row)
      const before = this.known.get(row.id)
      if (before?.session && before.key === key && !before.session.busySince && Date.now() - row.updated > FRESH) {
        now.set(row.id, before)
        continue
      }
      try {
        const { prompts, ...rest } = read(db, tables, row)
        const last = prompts.at(-1)?.content
        now.set(row.id, { key, session: { ...row, ...rest, promptCount: prompts.length, lastPrompt: last && last.length > MAX_LAST_PROMPT ? `${last.slice(0, MAX_LAST_PROMPT)}…` : last } })
      } catch {
        now.set(row.id, { key })
      }
      // SQLite answers at once or not at all, so this is where anything else gets its turn.
      await new Promise(setImmediate)
    }
    return now
  }
}

/** Version 2 takes the sessions of version 1 over, and leaves the old tables behind. */
const tablesOf = (db: DatabaseSync) =>
  (db.prepare('SELECT 1 FROM sqlite_master WHERE type = \'table\' AND name = \'session_v2\'').get() ? VERSION_2 : VERSION_1)

const read = (db: DatabaseSync, { messages, tools }: typeof VERSION_2, row: SessionRow): Activity => activityOf(
  row,
  db.prepare(messages).all(row.id, row.created) as unknown as MessageRow[],
  db.prepare(tools).all(row.id, row.created) as unknown as ToolRow[],
)
