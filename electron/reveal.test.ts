import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SessionDetail } from '../core/contract'
import type { Session } from '../core/merge'
import { createReveal, isRevealAllowed } from './reveal'

const HOME = '/Users/dev'

describe('isRevealAllowed', () => {
  it.each<[string, string, string[], boolean]>([
    ['a file inside a root', '/Users/dev/proj/src/a.ts', ['/Users/dev/proj'], true],
    ['a name that starts with two dots', '/Users/dev/proj/..a.ts', ['/Users/dev/proj'], true],
    ['the root itself', '/Users/dev/proj', ['/Users/dev/proj'], true],
    ['a file outside every root', '/Users/dev/other/a.ts', ['/Users/dev/proj'], false],
    ['a way out of a root', '/Users/dev/proj/../../etc/passwd', ['/Users/dev/proj'], false],
    ['a folder whose name starts the same', '/Users/dev/proj2/a.ts', ['/Users/dev/proj'], false],
    ['the home folder as a root', '/Users/dev/secret.txt', [HOME], false],
    ['the whole disk as a root', '/etc/hosts', ['/'], false],
    ['a folder above home as a root', '/Users/other/a.ts', ['/Users'], false],
  ])('%s', (_name, file, roots, allowed) => expect(isRevealAllowed(file, roots, HOME)).toBe(allowed))
})

describe('reveal', () => {
  let dir: string
  let cwd: string
  const show = vi.fn()
  beforeEach(async () => {
    show.mockClear()
    dir = await realpath(await mkdtemp(path.join(tmpdir(), 'operator-')))
    cwd = path.join(dir, 'project')
    await mkdir(cwd)
    await writeFile(path.join(cwd, 'a.ts'), '')
    await writeFile(path.join(dir, 'secret'), '')
  })
  afterEach(() => rm(dir, { recursive: true }))

  const setUp = ({ files = [], roots = [cwd], folder = cwd, home = HOME, reveal = true }: {
    files?: string[]; roots?: string[]; folder?: string; home?: string; reveal?: boolean
  } = {}) => {
    const answer = { filesModified: files }
    const detail = vi.fn(async () => answer as unknown as SessionDetail)
    const sessions = {
      list: () => [{ key: 'acme:s1', cwd: folder, can: { reveal } } as unknown as Session],
      detail,
      revealRoots: async () => roots,
    }
    return { answer, detail, ...createReveal({ sessions, home, show }) }
  }

  it("shows the session's folder", async () => {
    expect(await setUp().reveal('acme:s1')).toEqual({ ok: true })
    expect(show).toHaveBeenCalledWith(cwd)
  })

  it('shows a changed file, by its full path or from the session folder', async () => {
    const { reveal } = setUp({ files: [path.join(cwd, 'a.ts'), 'a.ts'] })
    for (const index of [0, 1]) {
      expect(await reveal('acme:s1', index)).toEqual({ ok: true })
      expect(show).toHaveBeenLastCalledWith(path.join(cwd, 'a.ts'))
    }
  })

  it('takes the number from the list the window has, not from a newer one', async () => {
    const { answer, detail, reveal, readDetail } = setUp({ files: ['a.ts'] })
    await readDetail('acme:s1')
    answer.filesModified = ['new.ts', 'a.ts']
    expect(await reveal('acme:s1', 0)).toEqual({ ok: true })
    expect(show).toHaveBeenCalledWith(path.join(cwd, 'a.ts'))
    expect(detail).toHaveBeenCalledTimes(1)
  })

  it('shows nothing for a session in the home folder or the whole disk', async () => {
    const inHome = setUp({ home: cwd, files: ['a.ts'] })
    expect(await inHome.reveal('acme:s1')).toMatchObject({ ok: false })
    expect(await inHome.reveal('acme:s1', 0)).toMatchObject({ ok: false })
    expect(await setUp({ folder: '/', roots: ['/'] }).reveal('acme:s1')).toMatchObject({ ok: false })
    expect(show).not.toHaveBeenCalled()
  })

  it('refuses a link inside the folder that leads out of it', async () => {
    await symlink(path.join(dir, 'secret'), path.join(cwd, 'link'))
    expect(await setUp({ files: ['link'] }).reveal('acme:s1', 0)).toMatchObject({ ok: false })
    expect(show).not.toHaveBeenCalled()
  })

  it('works when the folder itself is behind a link', async () => {
    const link = path.join(dir, 'link')
    await symlink(cwd, link)
    expect(await setUp({ folder: link, roots: [link], files: ['a.ts'] }).reveal('acme:s1', 0)).toEqual({ ok: true })
  })

  it('says when the file or the folder has gone', async () => {
    const { reveal } = setUp({ files: ['deleted.ts'] })
    expect(await reveal('acme:s1', 0)).toEqual({ ok: false, error: 'That file no longer exists.' })
    await rm(cwd, { recursive: true })
    expect(await reveal('acme:s1')).toEqual({ ok: false, error: 'That folder no longer exists.' })
  })

  it('refuses a session or a file that is not there', async () => {
    const { reveal } = setUp()
    expect(await reveal('acme:nope')).toMatchObject({ ok: false })
    expect(await reveal('acme:s1', 3)).toMatchObject({ ok: false })
  })

  it('knows when a folder has gone, and only asks about folders on this computer', async () => {
    const gone = path.join(dir, 'gone')
    expect(await setUp().folderGone('acme:s1')).toBe(false)
    expect(await setUp({ folder: gone }).folderGone('acme:s1')).toBe(true)
    expect(await setUp({ folder: path.join(cwd, 'a.ts') }).folderGone('acme:s1')).toBe(true)
    expect(await setUp({ folder: gone, reveal: false }).folderGone('acme:s1')).toBe(false)
  })
})
