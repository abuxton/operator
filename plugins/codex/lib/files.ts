// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import fs from 'node:fs'
import readline from 'node:readline'
import zlib from 'node:zlib'
import type { PlatformResult } from '../../../core/contract'

export type ForEachLine = (file: string, onLine: (line: string) => void) => Promise<boolean>

/** Streams a file line by line, unpacking a `.zst`, and says whether it got to the end. Only one line is in memory at a time. */
export const forEachLine: ForEachLine = async (file, onLine) => {
  const stream = fs.createReadStream(file, { highWaterMark: 1 << 16 })
  const unpacked = file.endsWith('.zst') ? stream.pipe(zlib.createZstdDecompress()) : stream
  // `pipe` doesn't pass an error on.
  stream.on('error', (error) => unpacked.destroy(error))
  try {
    for await (const line of readline.createInterface({ input: unpacked, crlfDelay: Infinity })) onLine(line)
    return true
  } catch {
    return false
  } finally {
    stream.destroy()
    unpacked.destroy()
  }
}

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

/** What was made of each file, made again only when the file's size or time changes. */
export class FileCache<T> {
  private readonly known = new Map<string, { size: number; mtimeMs: number; value: T }>()
  private used = new Set<string>()

  /** `parse` gives null when the read failed: the last value stays, and the next call tries again. Undefined when the file is gone. */
  async read(file: string, parse: (file: string) => Promise<T | null>): Promise<{ value?: T; mtimeMs: number; failed: boolean } | undefined> {
    this.used.add(file)
    const now = await fs.promises.stat(file).catch(() => null)
    if (!now?.isFile()) return undefined
    const { size, mtimeMs } = now
    const before = this.known.get(file)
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

/** Whether an agent's data is there, as `detect` says it. `folders` are the ones inside `dir` that hold sessions. */
export async function detectFolder(dir: string, folders: string[]): Promise<PlatformResult<'detect'>> {
  const look = (place: string) => fs.promises.stat(place).then((stat) => stat.isDirectory(), (error: NodeJS.ErrnoException) =>
    (error.code === 'EACCES' || error.code === 'EPERM' ? null : false))
  const found = await Promise.all(folders.map(look))
  if (found.includes(true)) return { available: true }
  const closed = folders[found.indexOf(null)]
  if (closed) return { available: false, reason: `Operator isn't allowed to read ${closed}` }
  return { available: false, problem: await look(dir) === false ? 'not-installed' : 'no-data', reason: `It looked in ${dir}` }
}
