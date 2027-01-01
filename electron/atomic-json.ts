import { randomUUID } from 'node:crypto'
import { chmod, mkdir, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'

const KEEP_TRYING_MS = 2000
const IN_USE = ['EPERM', 'EACCES', 'EBUSY']

/** Windows refuses to replace a file while another program has it open, such as an editor or a virus scanner. That is soon over. */
async function replace(temporary: string, file: string): Promise<void> {
  const giveUp = Date.now() + KEEP_TRYING_MS
  for (let wait = 5; ; wait = Math.min(wait * 2, 100)) {
    try {
      return await rename(temporary, file)
    } catch (error) {
      const inUse = process.platform === 'win32' && IN_USE.includes((error as NodeJS.ErrnoException).code ?? '')
      if (!inUse || Date.now() > giveUp) throw error
    }
    await pause(wait)
  }
}

/** Writes a temporary file, then renames it, so a crash never leaves half a file. */
export async function atomicWrite(file: string, text: string, mode?: number): Promise<void> {
  const temporary = `${file}.${randomUUID()}.tmp`
  await mkdir(path.dirname(file), { recursive: true })
  try {
    await writeFile(temporary, text)
    if (mode !== undefined) await chmod(temporary, mode)
    await replace(temporary, file)
  } catch (error) {
    await rm(temporary, { force: true })
    throw error
  }
}

export const atomicWriteJson = (file: string, data: unknown): Promise<void> => atomicWrite(file, `${JSON.stringify(data, null, 2)}\n`)
