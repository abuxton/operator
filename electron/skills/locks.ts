import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { z } from 'zod'

const text = z.string().optional().catch(undefined)
const entry = z.object({ source: z.string(), sourceType: z.string(), sourceUrl: text, ref: text, commit: text, skillPath: text, updatedAt: text, computedHash: text })
const lock = z.object({ skills: z.record(z.string(), z.unknown()) })

/** What a lock file says about one skill. `name` is its name there, which can have spaces. */
export type LockEntry = z.infer<typeof entry> & { name: string }

/** A skill's folder, from its name, as the tool makes it. */
export const folderOf = (name: string): string => name.toLowerCase().normalize('NFC').replace(/[^a-z0-9._]+/g, '-').replace(/^[.-]+|[.-]+$/g, '').slice(0, 255)

/** Where the tool keeps its list: in the project, or for everything, in one place of its own. */
export function lockFile(projectDir: string | undefined, home: string, env: NodeJS.ProcessEnv): string {
  if (projectDir) return path.join(projectDir, 'skills-lock.json')
  return env.XDG_STATE_HOME ? path.join(env.XDG_STATE_HOME, 'skills/.skill-lock.json') : path.join(home, '.agents/.skill-lock.json')
}

/** The skills in a lock file, by folder name. None when there is no file. One that can't be read is an error, because the tool would stop at it too. */
export async function readLock(file: string): Promise<Map<string, LockEntry>> {
  const raw = await readFile(file, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return null
    throw error
  })
  if (raw === null) return new Map()
  let found
  try { found = lock.parse(JSON.parse(raw)) } catch { throw new Error(`${file} can't be read. Fix it or take it away first.`) }
  return new Map(Object.entries(found.skills).flatMap(([name, value]) => {
    const { data } = entry.safeParse(value)
    return data ? [[folderOf(name), { ...data, name }] as const] : []
  }))
}
