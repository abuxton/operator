import { lstat, readdir, readFile, rm } from 'node:fs/promises'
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
  archivedAt: z.iso.datetime().optional(),
})

/** How much there is of one agent's sessions. */
export interface MetaCount { agent: string; sessions: number; damaged: number }

export interface MetaStore {
  /** By session key. */
  all(): Map<string, SessionMeta>
  set(key: string, patch: Partial<SessionMeta>): Promise<SessionMeta>
  /** For each agent that has any: how many sessions have something, and how many files can't be read. */
  counts(): MetaCount[]
  /** Deletes what there is of one agent's sessions, or of all. Says how many files are left if some can't be deleted. */
  clear(agent?: string): Promise<void>
  /** Settles when everything asked for so far is saved, or has failed. */
  settled(): Promise<void>
}

/** A session's file, and what a save that was cut off left behind. */
const OURS = /^(.+)\.json(\.[\da-f-]+\.tmp)?$/

const hasAny = ({ tags, notes, pinned, title, archivedAt }: SessionMeta) =>
  tags.length > 0 || notes !== '' || pinned || Boolean(title) || Boolean(archivedAt)

const list = (dir: string) => readdir(dir).catch((error: NodeJS.ErrnoException) => {
  if (!['ENOENT', 'ENOTDIR'].includes(error.code ?? '')) console.error('Could not read session notes:', error)
  return []
})

/** Tags, notes, pins, renames and what is archived, in `<dir>/<agent>/<nativeId>.json`. */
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
    counts() {
      const counts = new Map<string, MetaCount>()
      const add = (key: string, what: 'sessions' | 'damaged') => {
        const { agent } = parseSessionKey(key) ?? { agent: '' }
        const count = counts.get(agent) ?? { agent, sessions: 0, damaged: 0 }
        counts.set(agent, { ...count, [what]: count[what] + 1 })
      }
      for (const [key, meta] of known) if (hasAny(meta)) add(key, 'sessions')
      for (const key of corrupt) add(key, 'damaged')
      return [...counts.values()].sort((a, b) => (a.agent < b.agent ? -1 : 1))
    },
    clear(agent) {
      const cleared = queue.then(async () => {
        let left = 0
        const remove = async (file: string) => rm(file).then(() => true, (error) => {
          left += 1
          console.error(`Could not delete ${file}:`, error)
          return false
        })
        const forget = (isGone: (key: string) => boolean) => {
          for (const key of [...known.keys()].filter(isGone)) known.delete(key)
          for (const key of [...corrupt].filter(isGone)) corrupt.delete(key)
        }
        for (const folder of (await list(dir)).filter((name) => !agent || name === agent)) {
          const at = path.join(dir, folder)
          const info = await lstat(at)
          // Only the link goes, and what it leads to stays.
          if (info.isSymbolicLink() && await remove(at)) forget((key) => key.startsWith(sessionKey(folder, '')))
          if (!info.isDirectory()) continue
          for (const name of await list(at)) {
            const id = OURS.exec(name)?.[1]
            if (id && await remove(path.join(at, name)) && name.endsWith('.json')) forget((key) => key === sessionKey(folder, id))
          }
        }
        if (left) throw new Error(`${left} file${left === 1 ? '' : 's'} couldn't be deleted, so what is in ${left === 1 ? 'it' : 'them'} is still there. The rest is gone.`)
      })
      queue = cleared.catch(() => undefined)
      return cleared
    },
    settled: async () => { await queue },
  }
}
