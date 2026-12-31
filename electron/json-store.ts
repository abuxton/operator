import { copyFile, readFile } from 'node:fs/promises'
import path from 'node:path'
import { atomicWriteJson } from './atomic-json'

export interface JsonStore<T> {
  get(): T
  /** Saves what `change` makes of the current value, and returns it. */
  update(change: (current: T) => T): Promise<T>
}

async function load<T>(file: string, parse: (raw: unknown) => T): Promise<T> {
  let text: string
  try {
    text = await readFile(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error(`Could not read ${file}:`, error)
    return parse(undefined)
  }
  try {
    return parse(JSON.parse(text))
  } catch {
    // Probably a slip in a hand edit. The next save would overwrite it, so keep a copy.
    const copy = file.replace(/\.json$/, '.invalid.json')
    console.error(`${path.basename(file)} is not valid JSON, so defaults are in use. Your file is kept as ${copy}`)
    await copyFile(file, copy).catch((error) => console.error('Could not keep a copy:', error))
    return parse(undefined)
  }
}

/** One JSON file held in memory. `parse` turns anything, or nothing, into a valid value. */
export async function openJsonStore<T>(file: string, parse: (raw: unknown) => T): Promise<JsonStore<T>> {
  let current: T = await load(file, parse)
  let queue: Promise<unknown> = Promise.resolve()
  return {
    get: () => current,
    update(change) {
      // One at a time, so overlapping changes build on each other.
      const saved = queue.then(async () => {
        const next = change(current)
        await atomicWriteJson(file, next)
        current = next
      }).then(() => current)
      queue = saved.catch(() => undefined)
      return saved
    },
  }
}
