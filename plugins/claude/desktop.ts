import fs from 'node:fs'
import path from 'node:path'
import type { PlatformRuntime, SessionAnnotation } from '../../core/contract'
import { levelDbFingerprint } from './lib/desktop/leveldb'
import { projectSessionTitle, readProjects as readProjectNames } from './lib/desktop/projects'
import { createSessionReader } from './lib/desktop/sessions'

interface Options {
  /** The desktop app's own data folder. */
  dir: string
  /** The first prompt of each session that a project started, by session id. The CLI platform fills it as it reads. */
  projectPrompts: ReadonlyMap<string, string>
  readProjects?: typeof readProjectNames
}

/**
 * What the Claude desktop app knows about sessions. It runs Claude Code, so the sessions themselves are in
 * Claude Code's folder and the CLI platform lists them. This one only adds to them. Reads only.
 */
export function createDesktop({ dir, projectPrompts, readProjects = readProjectNames }: Options) {
  const readSessions = createSessionReader(dir)
  const localStorage = path.join(dir, 'Local Storage', 'leveldb')
  let projects: { fingerprint: string | null; names: Map<string, string> } | undefined

  async function projectNames(): Promise<Map<string, string>> {
    const fingerprint = await levelDbFingerprint(localStorage)
    if (projects?.fingerprint !== fingerprint) projects = { fingerprint, names: await readProjects(localStorage) }
    return projects!.names
  }

  return {
    async detect() {
      try {
        await fs.promises.readdir(dir)
        return { available: true }
      } catch (error) {
        const missing = (error as NodeJS.ErrnoException).code === 'ENOENT'
        return { available: false, reason: missing ? "The Claude desktop app isn't installed." : `Operator can't read the Claude desktop app's data at ${dir}` }
      }
    },

    async annotate(nativeIds: string[]) {
      const sessions = await readSessions()
      const notes: Record<string, SessionAnnotation> = {}
      for (const id of nativeIds) {
        const session = sessions.get(id)
        if (!session) continue
        const prompt = session.title ? undefined : projectPrompts.get(id)
        const title = session.title ?? (prompt && projectSessionTitle(prompt, await projectNames()))
        notes[id] = { ...(title ? { title } : {}), badges: ['DESKTOP', session.fromProject ? 'PROJECT' : 'CHAT'] }
      }
      return notes
    },
  } satisfies PlatformRuntime
}
