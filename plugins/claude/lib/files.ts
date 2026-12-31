// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import type { PlatformResult } from '../../../core/contract'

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

/**
 * Session ids Claude Code reports as running: ~/.claude/sessions/<pid>.json files whose pid is
 * alive. Only the `pid` and `sessionId` fields are read; nothing else in those files is used.
 * Null when the folder can't be read, so nothing is known about what runs.
 */
export async function liveClaudeSessionIds(sessionsDir: string, isAlive: (pid: number) => boolean): Promise<Set<string> | null> {
  const live = new Set<string>()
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
      if (typeof d?.sessionId === 'string' && typeof d?.pid === 'number' && isAlive(d.pid)) live.add(d.sessionId)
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
