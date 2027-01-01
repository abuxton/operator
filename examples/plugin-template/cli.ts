import fs from 'node:fs'
import path from 'node:path'
import { PlatformError, type PlatformRuntime, type PluginContext, type SessionRecord } from '../../core/contract'
import { parseSession, type ParsedSession } from './parse'

/** The list is sent to the window whole, so a pasted file must not travel with it. `detail` has every prompt in full. */
const MAX_LAST_PROMPT = 2000
/** Also what may follow `--resume`, so it can't start with a dash. */
const SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/

interface Options {
  /** The agent's data folder. */
  dir: string
  log: PluginContext['log']
  /** Told on every scan how many sessions couldn't be read. */
  unreadable(count: number): void
}

/** The agent's sessions, one file each. Reads only. */
export function createCli({ dir, log, unreadable }: Options) {
  const sessions = path.join(dir, 'sessions')
  /** What was made of each file. It is read again only when its size or time changes. */
  const known = new Map<string, { size: number; mtimeMs: number; session?: ParsedSession }>()

  const fileOf = (id: string) => path.join(sessions, `${id}.jsonl`)

  /** Undefined when it can't be read. */
  async function read(id: string): Promise<ParsedSession | undefined> {
    const file = fileOf(id)
    try {
      const { size, mtimeMs } = await fs.promises.stat(file)
      const before = known.get(id)
      if (before?.size === size && before.mtimeMs === mtimeMs) return before.session
      const session = await parseSession(file)
      if (!session) log('warn', `Could not read ${file}`)
      known.set(id, { size, mtimeMs, session })
      return session
    } catch {
      // It went away or is locked, so ask again next time.
      known.delete(id)
      return undefined
    }
  }

  return {
    async detect() {
      const look = (folder: string) => fs.promises.readdir(folder).then(() => 'there', (error: NodeJS.ErrnoException) => error.code)
      const found = await look(sessions)
      if (found === 'there') return { available: true }
      if (found === 'EACCES' || found === 'EPERM') return { available: false, reason: `Operator isn't allowed to read ${sessions}` }
      return { available: false, problem: await look(dir) === 'there' ? 'no-data' as const : 'not-installed' as const, reason: `It looked in ${dir}` }
    },

    async scan() {
      // The system's own message isn't written for the person, who sees this one.
      const ids = (await fs.promises.readdir(sessions).catch(() => { throw new Error(`Operator couldn't read ${sessions}`) }))
        .filter((name) => name.endsWith('.jsonl')).map((name) => name.slice(0, -'.jsonl'.length)).filter((id) => SESSION_ID.test(id))
      for (const id of known.keys()) if (!ids.includes(id)) known.delete(id)

      const records: SessionRecord[] = []
      // One at a time, so that a big folder doesn't fill the memory.
      for (const id of ids) {
        const session = await read(id)
        if (session) records.push(recordOf(id, session))
      }
      unreadable(ids.length - records.length)
      if (ids.length && !records.length) throw new PlatformError('unreadable', `None of the ${ids.length} files in ${sessions} could be read.`)
      return records
    },

    async detail(id: string) {
      const session = SESSION_ID.test(id) ? await read(id) : undefined
      if (!session) return null
      return {
        userMessages: session.prompts.map(({ text, at }) => ({ content: text, timestamp: at })),
        // The agent doesn't record these.
        tokenHistory: [],
        compactions: [],
        filesModified: [],
      }
    },

    async revealRoots(id: string) {
      const session = SESSION_ID.test(id) ? await read(id) : undefined
      return session?.cwd ? [session.cwd] : []
    },
  } satisfies PlatformRuntime
}

function recordOf(id: string, { title, cwd, version, createdAt, updatedAt, prompts, models, daily }: ParsedSession): SessionRecord {
  return {
    nativeId: id,
    title, cwd, createdAt, updatedAt, models, daily,
    agentVersion: version,
    // Nothing tells whether it is open, and Operator doesn't guess.
    status: 'unknown',
    kind: 'coding',
    lastPrompt: prompts.at(-1)?.text.slice(0, MAX_LAST_PROMPT),
    promptCount: prompts.length,
    toolsUsed: [],
    agentTypes: [],
    contextMissing: 'not-recorded',
    badges: ['CLI'],
    continueCommand: `plugin-template --resume ${id}`,
  }
}
