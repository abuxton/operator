// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import type { PlatformResult } from '../../../core/contract'

export type ForEachLine = (file: string, onLine: (line: string) => void) => Promise<boolean>

/**
 * Streams a file line by line, and says whether it got to the end. A session's events can be over
 * 80 MB, so never read them whole: only one line is in memory at a time.
 */
export const forEachLine: ForEachLine = async (file, onLine) => {
  const stream = fs.createReadStream(file, { encoding: 'utf-8', highWaterMark: 1 << 16 })
  try {
    for await (const line of readline.createInterface({ input: stream, crlfDelay: Infinity })) onLine(line)
    return true
  } catch {
    return false
  } finally {
    stream.destroy()
  }
}

/** Null when it can't be read. */
export const readText = (file: string): Promise<string | null> => fs.promises.readFile(file, 'utf8').catch(() => null)

/** Runs `mapper` over the items, at most `limit` at once. */
export async function mapWithConcurrency<T, R>(items: T[], limit: number, mapper: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length)
  let cursor = 0
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const i = cursor++
      results[i] = await mapper(items[i])
    }
  }))
  return results
}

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

/** Whether some app has the session open now. While one does, Copilot keeps `inuse.<pid>.lock` in the session's folder. */
export async function isOpen(sessionDir: string): Promise<boolean> {
  const names = await fs.promises.readdir(sessionDir).catch(() => [])
  // A crash leaves the file behind. Once the computer restarts, its number can belong to any process.
  const started = Date.now() - os.uptime() * 1000 - 60_000
  for (const name of names) {
    const pid = /^inuse\.(\d+)\.lock$/.exec(name)?.[1]
    if (!pid || !isPidAlive(Number(pid))) continue
    const lock = await fs.promises.stat(path.join(sessionDir, name)).catch(() => null)
    if (lock && lock.mtimeMs >= started) return true
  }
  return false
}

export interface Read<T> {
  /** What the file said when it could last be read. Undefined when it never could, or is gone. */
  value?: T
  mtimeMs?: number
  /** It is there, but this time it couldn't be read. */
  failed: boolean
}

/** What was made of each file, made again only when the file's size or time changes. */
export class FileCache {
  private readonly known = new Map<string, { size: number; mtimeMs: number; value: unknown }>()
  private used = new Set<string>()

  /** `parse` gives null when the read failed, so that the next call tries again. */
  async read<T>(file: string, parse: (file: string) => Promise<T | null>): Promise<Read<T>> {
    this.used.add(file)
    const now = await fs.promises.stat(file).catch(() => null)
    if (!now?.isFile()) {
      this.known.delete(file)
      return { failed: false }
    }
    const { size, mtimeMs } = now
    const before = this.known.get(file) as { size: number; mtimeMs: number; value: T } | undefined
    if (before && before.size === size && before.mtimeMs === mtimeMs) return { value: before.value, mtimeMs, failed: false }
    const value = await parse(file)
    if (value === null) return { value: before?.value, mtimeMs, failed: true }
    this.known.set(file, { size, mtimeMs, value })
    return { value, mtimeMs, failed: false }
  }

  /** Forgets the files nobody asked for since the last call. */
  sweep(): void {
    for (const file of this.known.keys()) if (!this.used.has(file)) this.known.delete(file)
    this.used = new Set()
  }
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
