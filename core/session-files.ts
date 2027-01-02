// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import fs from 'node:fs'
import os from 'node:os'
import type { PlatformResult } from './contract'

// For plugins whose agent keeps its sessions in files.

/**
 * Gives each line from the byte `from` on, and says whether it got to the end of the file. `end` is the place in the file
 * just after the line. The last line has none if nothing ends it, because it may still be being written.
 */
export type ForEachLine = (file: string, onLine: (line: string, end?: number) => void, from?: number) => Promise<boolean>

const NEW_LINE = 10

/** Streams a file. A session's events can be over 250 MB, so never read them whole: only one line is in memory at a time. */
export const forEachLine: ForEachLine = async (file, onLine, from = 0) => {
  const stream = fs.createReadStream(file, { start: from, highWaterMark: 1 << 16 })
  const textOf = (bytes: Buffer) => bytes.toString('utf8', 0, bytes.at(-1) === 13 ? bytes.length - 1 : bytes.length)
  /** The line that the last piece of the file broke off in. */
  let begun: Buffer[] = []
  let at = from
  try {
    for await (const piece of stream as AsyncIterable<Buffer>) {
      let start = 0
      for (let end = piece.indexOf(NEW_LINE); end >= 0; end = piece.indexOf(NEW_LINE, start)) {
        const rest = piece.subarray(start, end)
        onLine(textOf(begun.length ? Buffer.concat([...begun, rest]) : rest), at + end + 1)
        begun = []
        start = end + 1
      }
      if (start < piece.length) begun.push(piece.subarray(start))
      at += piece.length
    }
    if (begun.length) onLine(textOf(Buffer.concat(begun)))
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

/** A file from before this moment was left by a crash or a power cut: the computer has started since, and its process number can belong to any program. */
export const computerStarted = (): number => Date.now() - os.uptime() * 1000 - 60_000

/** A time as the contract wants it, or undefined when it isn't one. */
export function isoTime(value: unknown): string | undefined {
  const time = typeof value === 'string' ? Date.parse(value) : NaN
  return Number.isNaN(time) ? undefined : new Date(time).toISOString()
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

/** Whether an agent's data is there, as `detect` says it. `folders` are the ones inside `dir` that hold the sessions. */
export async function detectFolder(dir: string, ...folders: string[]): Promise<PlatformResult<'detect'>> {
  const look = (place: string) => fs.promises.stat(place).then((stat) => stat.isDirectory(), (error: NodeJS.ErrnoException) =>
    (error.code === 'EACCES' || error.code === 'EPERM' ? null : false))
  const found = await Promise.all(folders.map(look))
  if (found.includes(true)) return { available: true }
  const closed = folders[found.indexOf(null)]
  if (closed) return { available: false, reason: `Operator isn't allowed to read ${closed}` }
  return { available: false, problem: await look(dir) === false ? 'not-installed' : 'no-data', reason: `It looked in ${dir}` }
}
