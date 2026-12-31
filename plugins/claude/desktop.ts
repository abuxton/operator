import fs from 'node:fs'
import path from 'node:path'
import type { PlatformRuntime, SessionAnnotation } from '../../core/contract'
import { levelDbFingerprint } from './lib/desktop/leveldb'
import { namesInPrompts, projectSessionTitle, readProjects as readProjectNames } from './lib/desktop/projects'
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
  /** Undefined until the first read. Null means there is no database. */
  let fingerprint: string | null | undefined
  /** Every name the app has given while Operator runs: its list only has recent projects. */
  const fromApp = new Map<string, string>()

  async function projectNames(): Promise<Map<string, string>> {
    const now = await levelDbFingerprint(localStorage)
    if (now !== fingerprint) for (const [id, name] of await readProjects(localStorage)) fromApp.set(id, name)
    fingerprint = now
    return new Map([...namesInPrompts(projectPrompts.values()), ...fromApp])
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
      let names: Map<string, string> | undefined
      for (const id of nativeIds) {
        const session = sessions.get(id)
        const prompt = projectPrompts.get(id)
        // A project can also start one without the app, which then has no note of it.
        if (!session && !prompt) continue
        let title = session?.title
        if (!title && prompt) title = projectSessionTitle(prompt, names ??= await projectNames())
        const badges = [...(session ? ['DESKTOP'] : []), !session || session.fromProject ? 'PROJECT' : 'CHAT']
        notes[id] = { ...(title ? { title } : {}), badges }
      }
      return notes
    },
  } satisfies PlatformRuntime
}
