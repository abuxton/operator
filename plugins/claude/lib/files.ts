// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import type { PlatformResult, SessionRecord } from '../../../core/contract'

/** True if a process with this pid exists (EPERM means it exists but isn't ours). */
export function isPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'EPERM'
  }
}

type Turn = SessionRecord['turn']
/** Claude Code's own words for how an open session stands (seen in 2.1.352). Its documentation doesn't list them, so any other word counts as not known. */
const TURNS = new Map<unknown, Turn>([['busy', 'working'], ['shell', 'working'], ['waiting', 'waiting'], ['idle', 'ready']])
/** It also waits while a menu is open, which can be for days and isn't a question. */
const DIALOG = 'dialog open'

/**
 * The sessions Claude Code reports as running, and whose turn it is in each: ~/.claude/sessions/<pid>.json files whose
 * pid is alive. Only `pid`, `sessionId`, `status` and `waitingFor` are read. Versions before 2.1.119 have no `status`.
 * Null when the folder can't be read, so nothing is known about what runs.
 */
export async function liveClaudeSessions(sessionsDir: string, isAlive: (pid: number) => boolean): Promise<Map<string, Turn> | null> {
  const live = new Map<string, Turn>()
  let names: string[]
  try {
    names = (await fs.promises.readdir(sessionsDir)).filter((n) => n.endsWith('.json'))
  } catch {
    return null
  }
  // A file left behind by a crash or a power cut names a process that is gone, and its number gets used again.
  const started = Date.now() - os.uptime() * 1000 - 60_000
  for (const name of names) {
    try {
      const file = path.join(sessionsDir, name)
      if ((await fs.promises.stat(file)).mtimeMs < started) continue
      const d = JSON.parse(await fs.promises.readFile(file, 'utf-8'))
      if (typeof d?.sessionId === 'string' && typeof d?.pid === 'number' && isAlive(d.pid)) live.set(d.sessionId, d.waitingFor === DIALOG ? undefined : TURNS.get(d.status))
    } catch { /* corrupt or unreadable — ignore */ }
  }
  return live
}

/** A file's size and time of last change. */
export interface Fingerprint { size: number; mtimeMs: number }

/** Null when the file is gone. */
export async function fileFingerprint(file: string): Promise<Fingerprint | null> {
  try {
    const { size, mtimeMs } = await fs.promises.stat(file)
    return { size, mtimeMs }
  } catch {
    return null
  }
}

/**
 * Streams a file line by line, and says whether it got to the end. Transcripts can be very large, so
 * never read one whole: only one line is in memory at a time.
 */
export async function forEachLine(p: string, onLine: (line: string) => void): Promise<boolean> {
  let stream: fs.ReadStream
  try {
    stream = fs.createReadStream(p, { encoding: 'utf-8', highWaterMark: 1 << 16 })
  } catch {
    return false
  }
  try {
    const rl = readline.createInterface({ input: stream, crlfDelay: Infinity })
    try {
      for await (const line of rl) onLine(line)
    } finally {
      rl.close()
    }
    return true
  } catch {
    return false
  } finally {
    stream.destroy()
  }
}

/** Runs `mapper` over the items, at most `limit` at once. */
export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  mapper: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let cursor = 0
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    for (;;) {
      const i = cursor++
      if (i >= items.length) return
      results[i] = await mapper(items[i])
    }
  })
  await Promise.all(workers)
  return results
}

/** Whether an agent's data is there, as `detect` says it. `folder` is the one inside `dir` that holds the sessions. */
export async function detectFolder(dir: string, folder: string): Promise<PlatformResult<'detect'>> {
  const look = (place: string) => fs.promises.stat(place).then((stat) => stat.isDirectory(), (error: NodeJS.ErrnoException) =>
    (error.code === 'EACCES' || error.code === 'EPERM' ? null : false))
  const found = await look(folder)
  if (found) return { available: true }
  if (found === null) return { available: false, reason: `Operator isn't allowed to read ${folder}` }
  return { available: false, problem: await look(dir) === false ? 'not-installed' : 'no-data', reason: `It looked in ${dir}` }
}
