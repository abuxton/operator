import { copyFile, readdir, readFile, rename, rm } from 'node:fs/promises'
import path from 'node:path'
import { z } from 'zod'
import { keptSession, toKept, yearOf, type KeptSession, type RememberedSession } from '../core/history'
import type { Session } from '../core/merge'
import { parseSessionKey } from '../core/session-key'
import { atomicWrite } from './atomic-json'

const SAVE_EVERY = 60_000
const DAY = 24 * 60 * 60_000
const FILE = /^(\d{4})\.json$/
/** Those files, the copies of damaged ones, and what a save that was cut off left behind. */
const OURS = /^\d{4}(\.damaged-\d+)?\.json(\.[\da-f-]+\.tmp)?$/

const historyFile = z.object({ began: z.iso.datetime(), sessions: z.array(z.unknown()) })

export interface HistoryStore {
  /** When counting began. */
  readonly began: string
  sessions(): RememberedSession[]
  /** Takes the numbers of sessions that a scan found. The scan's start says whether it was before the last `clear`. */
  record(sessions: Session[], scanStarted: number): void
  /** Forgets everything, and begins again. */
  clear(): Promise<void>
  /** Saves what isn't saved yet. */
  close(): Promise<void>
}

/** The numbers of every session Operator has seen, in `<dir>/<year it started>.json`. Agents delete old sessions. */
export async function openHistoryStore(dir: string): Promise<HistoryStore> {
  const known = new Map<string, KeptSession>()
  const unsaved = new Set<string>()
  /** Years whose file is there but can't be read. Saving would replace it. */
  const locked = new Set<string>()
  let began = new Date().toISOString()
  let clearedAt = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let queue: Promise<void> = Promise.resolve()

  const fileOf = (year: string) => path.join(dir, `${year}.json`)
  const names = () => readdir(dir).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') console.error('Could not read the daily numbers:', error)
    return []
  })

  async function load(year: string): Promise<void> {
    const file = fileOf(year)
    const copy = path.join(dir, `${year}.damaged-${Date.now()}.json`)
    let text: string
    try {
      text = await readFile(file, 'utf8')
    } catch (error) {
      locked.add(year)
      console.error(`Could not read ${file}, so it is left as it is:`, error)
      return
    }
    try {
      const parsed = historyFile.parse(JSON.parse(text))
      if (parsed.began < began) began = parsed.began
      const entries = parsed.sessions.map((entry) => keptSession.safeParse(entry))
      for (const { data } of entries) if (data) known.set(data.key, data)
      if (entries.every(({ success }) => success)) return
      console.error(`Some of ${file} is damaged, so there is a copy of it in ${copy}`)
      await copyFile(file, copy)
      // Mends it, so the next start doesn't make another copy.
      unsaved.add(year)
    } catch {
      console.error(`${file} is damaged, so it is now ${copy}`)
      await rename(file, copy).catch((error) => {
        locked.add(year)
        console.error('Could not rename it, so it is left as it is:', error)
      })
    }
  }
  for (const name of await names()) {
    const year = FILE.exec(name)?.[1]
    if (year) await load(year)
  }

  function save(): Promise<void> {
    clearTimeout(timer)
    timer = undefined
    queue = queue.then(async () => {
      for (const year of [...unsaved].filter((each) => !locked.has(each))) {
        unsaved.delete(year)
        const sessions = [...known.values()].filter((session) => yearOf(session) === year)
        try {
          await atomicWrite(fileOf(year), `${JSON.stringify({ began, sessions })}\n`)
        } catch (error) {
          unsaved.add(year)
          console.error('Could not save the daily numbers:', error)
        }
      }
    })
    return queue
  }

  return {
    get began() { return began },
    sessions: () => [...known.values()].map((session) => ({ ...session, agent: parseSessionKey(session.key)!.agent })),
    record(sessions, scanStarted) {
      if (scanStarted <= clearedAt) return
      const seenAt = new Date().toISOString()
      for (const session of sessions) {
        const before = known.get(session.key)
        const now = toKept(session, seenAt)
        known.set(now.key, now)
        // That it is still there isn't worth a save every ten seconds.
        const same = before && JSON.stringify({ ...before, seenAt }) === JSON.stringify(now)
        if (same && Date.parse(seenAt) - Date.parse(before.seenAt) < DAY) {
          known.set(now.key, { ...now, seenAt: before.seenAt })
          continue
        }
        unsaved.add(yearOf(now))
        if (before) unsaved.add(yearOf(before))
      }
      if (unsaved.size) timer ??= setTimeout(() => void save(), SAVE_EVERY)
    },
    async clear() {
      clearedAt = Date.now()
      began = new Date(clearedAt).toISOString()
      known.clear()
      locked.clear()
      unsaved.clear()
      // After a save that is under way, so it can't write the old numbers again.
      queue = queue.then(async () => {
        for (const name of await names()) if (OURS.test(name)) await rm(path.join(dir, name))
      })
      const removed = queue
      queue = queue.catch(() => undefined)
      await removed
      // Remembers when it began.
      unsaved.add(String(new Date(clearedAt).getUTCFullYear()))
      await save()
    },
    close: save,
  }
}
