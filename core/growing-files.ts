import fs from 'node:fs'
import { forEachLine, type ForEachLine } from './session-files'

/** Takes in a file line by line, and says what it comes to so far. `result` may be asked for again after more lines, so nothing in it may change later. */
export interface LineReader<T> {
  line(text: string): void
  result(): T
}

interface Followed {
  reader: LineReader<unknown>
  /** How many bytes it has taken in, up to the end of a line. */
  offset: number
  /** The last of those bytes. They are somewhere else once anything before them was changed. */
  last: Buffer
  changedAt: number
}

const LAST_BYTES = 256
/** A file that hasn't changed for this long is probably finished, and then what is known of it only takes up memory. */
const KEEP_FOR = 10 * 60_000

/** Reads files with one piece of JSON on each line that only get longer, such as a running session, and each time only what is new. */
export class GrowingFiles {
  private readonly followed = new Map<string, Followed>()
  private readonly busy = new Map<string, Promise<unknown>>()

  constructor(private readonly readLines: ForEachLine = forEachLine) {}

  /** What the whole file comes to. `create` is called when it has to be read from the beginning. Null when it can't be read. */
  async read<T>(file: string, create: () => LineReader<T>): Promise<T | null> {
    // One at a time, because two would both take in the same lines.
    const turn = (this.busy.get(file) ?? Promise.resolve()).then(() => this.next(file, create))
    this.busy.set(file, turn)
    try {
      return await turn
    } finally {
      if (this.busy.get(file) === turn) this.busy.delete(file)
    }
  }

  private async next<T>(file: string, create: () => LineReader<T>): Promise<T | null> {
    const known = this.followed.get(file)
    this.followed.delete(file)
    const isSame = known !== undefined && known.last.equals(await bytesBefore(file, known.offset))
    const reader = isSame ? known.reader as LineReader<T> : create()
    let offset = isSame ? known.offset : 0
    let unfinished: string | undefined
    const whole = await this.readLines(file, (text, end) => {
      if (end === undefined) {
        if (isJson(text)) reader.line(text)
        unfinished = text
        return
      }
      reader.line(text)
      offset = end
    }, offset)
    if (!whole) return null

    const changedAt = (await fs.promises.stat(file).catch(() => null))?.mtimeMs ?? 0
    // A last line that is complete was taken in, but its end wasn't there, so there is no place to go on from.
    if (Date.now() - changedAt < KEEP_FOR && !(unfinished !== undefined && isJson(unfinished))) {
      this.followed.set(file, { reader, offset, last: await bytesBefore(file, offset), changedAt })
    }
    return reader.result()
  }

  /** Forgets the files that are probably finished. They can still be read, from the beginning. */
  sweep(now = Date.now()): void {
    for (const [file, { changedAt }] of this.followed) if (now - changedAt >= KEEP_FOR) this.followed.delete(file)
  }
}

function isJson(text: string): boolean {
  try {
    JSON.parse(text)
    return true
  } catch {
    return false
  }
}

/** The bytes just before a place in a file, or fewer if the file is shorter or can't be read. */
async function bytesBefore(file: string, offset: number): Promise<Buffer> {
  const length = Math.min(LAST_BYTES, offset)
  const handle = await fs.promises.open(file).catch(() => null)
  if (!handle) return Buffer.alloc(0)
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(length), 0, length, offset - length)
    return buffer.subarray(0, bytesRead)
  } catch {
    return Buffer.alloc(0)
  } finally {
    await handle.close()
  }
}
