// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
// The desktop app describes each session it starts in <app folder>/claude-code-sessions/<account>/<organisation>/
// local_<id>.json, and names the Claude Code transcript that holds it. The format is the app's own and may change.
import fs from 'node:fs'
import path from 'node:path'
import { fileFingerprint, type Fingerprint } from '../files'

export interface DesktopSession {
  /** The transcript's id. */
  cliSessionId: string
  /** Unset when the app only has its placeholder. */
  title?: string
  lastActivityAt: number
  /** Started by a claude.ai project, not by the person in the app. */
  fromProject: boolean
}

export function parseDesktopSession(raw: unknown): DesktopSession | null {
  if (!raw || typeof raw !== 'object') return null
  const { cliSessionId, title, lastActivityAt, remoteControlSpawn } = raw as Record<string, unknown>
  if (typeof cliSessionId !== 'string' || !cliSessionId) return null
  return {
    cliSessionId,
    // Good titles and the placeholder are both marked "auto", so only its wording gives it away.
    title: typeof title === 'string' && title && !/^Local session\b/.test(title) ? title : undefined,
    lastActivityAt: typeof lastActivityAt === 'number' ? lastActivityAt : 0,
    fromProject: (remoteControlSpawn as { projectThreadChild?: unknown } | undefined)?.projectThreadChild === true,
  }
}

const list = (dir: string) => fs.promises.readdir(dir).catch(() => [] as string[])

/** Gives a function that reads the app's sessions, by transcript id. It opens only the files that changed since last time. */
export function createSessionReader(appDir: string): () => Promise<Map<string, DesktopSession>> {
  const root = path.join(appDir, 'claude-code-sessions')
  let known = new Map<string, Fingerprint & { session: DesktopSession | null }>()

  async function files(): Promise<string[]> {
    const accounts = (await list(root)).map((name) => path.join(root, name))
    const organisations = (await Promise.all(accounts.map(async (dir) => (await list(dir)).map((name) => path.join(dir, name))))).flat()
    return (await Promise.all(organisations.map(async (dir) =>
      (await list(dir)).filter((name) => /^local_.*\.json$/.test(name)).map((name) => path.join(dir, name))))).flat()
  }

  return async () => {
    const next: typeof known = new Map()
    for (const file of await files()) {
      const now = await fileFingerprint(file)
      if (!now) continue
      const before = known.get(file)
      let session = before?.session ?? null
      if (before?.size !== now.size || before.mtimeMs !== now.mtimeMs) {
        try {
          session = parseDesktopSession(JSON.parse(await fs.promises.readFile(file, 'utf8')))
        } catch { /* half-written, so what it said before still stands */ }
      }
      next.set(file, { ...now, session })
    }
    known = next

    const sessions = new Map<string, DesktopSession>()
    for (const { session } of known.values()) {
      const other = session && sessions.get(session.cliSessionId)
      if (session && (!other || other.lastActivityAt < session.lastActivityAt)) sessions.set(session.cliSessionId, session)
    }
    return sessions
  }
}
