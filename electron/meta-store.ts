import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { z } from 'zod'
import { EMPTY_META, type SessionMeta } from '../core/merge'
import { parseSessionKey, sessionKey } from '../core/session-key'
import { atomicWriteJson } from './atomic-json'

const sessionMeta = z.object({
  tags: z.array(z.string()),
  notes: z.string(),
  pinned: z.boolean(),
  title: z.string().optional(),
})

export interface MetaStore {
  /** By session key. */
  all(): Map<string, SessionMeta>
  set(key: string, patch: Partial<SessionMeta>): Promise<SessionMeta>
  /** Settles when everything asked for so far is saved, or has failed. */
  settled(): Promise<void>
}

const list = (dir: string) => readdir(dir).catch((error: NodeJS.ErrnoException) => {
  if (!['ENOENT', 'ENOTDIR'].includes(error.code ?? '')) console.error('Could not read session notes:', error)
  return []
})

/** Tags, notes, pins and renames, in `<dir>/<agent>/<nativeId>.json`. */
export async function openMetaStore(dir: string): Promise<MetaStore> {
  const known = new Map<string, SessionMeta>()
  const corrupt = new Set<string>()
  let queue: Promise<unknown> = Promise.resolve()

  for (const agent of await list(dir)) {
    const files = (await list(path.join(dir, agent))).filter((file) => file.endsWith('.json'))
    await Promise.all(files.map(async (file) => {
      const key = sessionKey(agent, file.slice(0, -'.json'.length))
      try {
        known.set(key, sessionMeta.parse(JSON.parse(await readFile(path.join(dir, agent, file), 'utf8'))))
      } catch (error) {
        corrupt.add(key)
        console.error(`Could not read the notes in ${path.join(dir, agent, file)}:`, error)
      }
    }))
  }

  return {
    all: () => known,
    set(key, patch) {
      const saved = queue.then(async () => {
        const parts = parseSessionKey(key)
        if (!parts) throw new Error('That is not a session')
        const file = path.join(dir, parts.agent, `${parts.nativeId}.json`)
        if (corrupt.has(key)) throw new Error(`this session's notes file is damaged: ${file} It was left as it is. Fix or delete it, then restart Operator.`)
        const next = { ...EMPTY_META, ...known.get(key), ...patch }
        await atomicWriteJson(file, next)
        known.set(key, next)
        return next
      })
      queue = saved.catch(() => undefined)
      return saved
    },
    settled: async () => { await queue },
  }
}
