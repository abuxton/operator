import fs from 'node:fs'
import readline from 'node:readline'
import zlib from 'node:zlib'
import type { LineReader } from '../../../core/growing-files'

/** Reads a file that Codex packed as `.zst`, which doesn't grow any more. Only one line is in memory at a time. Null when it can't be read. */
export async function readPacked<T>(file: string, reader: LineReader<T>): Promise<T | null> {
  const stream = fs.createReadStream(file, { highWaterMark: 1 << 16 })
  const unpacked = stream.pipe(zlib.createZstdDecompress())
  // `pipe` doesn't pass an error on.
  stream.on('error', (error) => unpacked.destroy(error))
  try {
    for await (const line of readline.createInterface({ input: unpacked, crlfDelay: Infinity })) reader.line(line)
    return reader.result()
  } catch {
    return null
  } finally {
    stream.destroy()
    unpacked.destroy()
  }
}
