import { lstat, readFile } from 'node:fs/promises'
import path from 'node:path'
import { MAX_DOCUMENT } from '../../core/plugin-doc'

/** The README.md in a package's own folder. Null when there is none, when it is a link to somewhere else, or when it is too long. */
export async function pluginDocument(dir: string): Promise<string | null> {
  const file = path.join(dir, 'README.md')
  try {
    const found = await lstat(file)
    return found.isFile() && found.size <= MAX_DOCUMENT ? await readFile(file, 'utf8') : null
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error('Could not read a plugin document:', error)
    return null
  }
}
