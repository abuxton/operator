import { randomUUID } from 'node:crypto'
import { chmod, mkdir, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

/** Writes a temporary file, then renames it, so a crash never leaves half a file. */
export async function atomicWrite(file: string, text: string, mode?: number): Promise<void> {
  const temporary = `${file}.${randomUUID()}.tmp`
  await mkdir(path.dirname(file), { recursive: true })
  try {
    await writeFile(temporary, text)
    if (mode !== undefined) await chmod(temporary, mode)
    await rename(temporary, file)
  } catch (error) {
    await rm(temporary, { force: true })
    throw error
  }
}

export const atomicWriteJson = (file: string, data: unknown): Promise<void> => atomicWrite(file, `${JSON.stringify(data, null, 2)}\n`)
