// Which paths "show in folder" may show. The window never sends a path, only a session and a number.
// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import { realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import type { ActionResult, SessionDetail } from '../core/contract'
import type { SessionStore } from './session-store'

function isInside(file: string, root: string): boolean {
  const relative = path.relative(root, file)
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)
}

/**
 * Whether a path is one of `roots` or inside one. The whole disk, the home folder and the folders above it don't
 * count, so a session started in `~` can't be used to show just any file.
 */
export function isRevealAllowed(file: string, roots: string[], home: string): boolean {
  return roots.map((root) => path.resolve(root)).some((root) =>
    root !== path.parse(root).root && !isInside(path.resolve(home), root) && isInside(path.resolve(file), root))
}

const isGone = (error: unknown) => ['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')
const refused = (error: string): ActionResult => ({ ok: false, error })

export function createReveal({ sessions, home, show }: {
  sessions: Pick<SessionStore, 'list' | 'detail' | 'revealRoots'>
  home: string
  show(file: string): void
}) {
  /** The files of the session that was read last, in the order the window has them. */
  let read: { key: string; files: string[] } | undefined
  const find = (key: string) => sessions.list().find((session) => session.key === key)

  async function readDetail(key: string): Promise<SessionDetail | null> {
    const detail = await sessions.detail(key)
    if (detail) read = { key, files: detail.filesModified }
    return detail
  }

  return {
    readDetail,

    /** Shows one of the files a session changed, or its folder. */
    async reveal(key: string, fileIndex?: number): Promise<ActionResult> {
      const session = find(key)
      if (!session) return refused('This session is no longer there.')
      if (fileIndex !== undefined && read?.key !== key) await readDetail(key)
      const file = fileIndex === undefined ? '' : read?.key === key ? read.files[fileIndex] : undefined
      // A file's own path may be whole, and is otherwise from the session's folder.
      if (file === undefined || (!session.cwd && !path.isAbsolute(file))) return refused("Operator doesn't know where that is.")
      const roots = await sessions.revealRoots(key)
      // Links are followed first, so one inside an allowed folder can't lead out of it.
      const real = (each: string) => realpath(each).catch(() => null)
      const allowed = (await Promise.all(roots.map(real))).filter((root) => root !== null)
      try {
        const target = await realpath(path.resolve(session.cwd ?? '/', file))
        if (!isRevealAllowed(target, allowed, await real(home) ?? home)) {
          return refused("Operator doesn't show this, because it isn't inside a project folder of this session.")
        }
        show(target)
        return { ok: true }
      } catch (error) {
        if (isGone(error)) return refused(`That ${file ? 'file' : 'folder'} no longer exists.`)
        throw error
      }
    },

    /** Whether the folder a session ran in has gone. False when that can't be told, or when it isn't on this computer. */
    async folderGone(key: string): Promise<boolean> {
      const session = find(key)
      if (!session?.cwd || !session.can.reveal) return false
      return stat(session.cwd).then((found) => !found.isDirectory(), isGone)
    },
  }
}
