// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createSessionReader, parseDesktopSession } from './sessions'

describe('parseDesktopSession', () => {
  it('reads a session file, and ignores one without a transcript', () => {
    expect(parseDesktopSession({ sessionId: 'local_1', cliSessionId: 'abc', title: 'Plan kitchen', cwd: '/src', lastActivityAt: 1000 }))
      .toEqual({ cliSessionId: 'abc', title: 'Plan kitchen', lastActivityAt: 1000, fromProject: false })
    expect(parseDesktopSession({ sessionId: 'local_2' })).toBeNull()
    for (const odd of [null, 'text', [], 3]) expect(parseDesktopSession(odd)).toBeNull()
  })

  it('takes the placeholder for no title', () => {
    expect(parseDesktopSession({ cliSessionId: 'x', title: 'Local session (from a project)' })?.title).toBeUndefined()
  })

  it('knows a session that a project started', () => {
    expect(parseDesktopSession({ cliSessionId: 'c', remoteControlSpawn: { projectThreadChild: true } })?.fromProject).toBe(true)
  })
})

describe('createSessionReader', () => {
  let dir: string
  let org: string
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-desktop-'))
    org = path.join(dir, 'claude-code-sessions', 'account', 'org')
    fs.mkdirSync(org, { recursive: true })
  })
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))
  const put = (name: string, content: object | string, folder = org) => {
    fs.mkdirSync(folder, { recursive: true })
    fs.writeFileSync(path.join(folder, name), typeof content === 'string' ? content : JSON.stringify(content))
  }

  it('reads every account and organisation, and skips what is not a session', async () => {
    put('local_a.json', { cliSessionId: 'a' })
    put('local_b.json', { cliSessionId: 'b' }, path.join(dir, 'claude-code-sessions', 'other', 'org'))
    put('local_c.json', '{half')
    put('scheduled-tasks.json', { cliSessionId: 'd' })
    expect([...(await createSessionReader(dir)()).keys()].sort()).toEqual(['a', 'b'])
  })

  it('goes by the latest of two files about one transcript', async () => {
    put('local_1.json', { cliSessionId: 'a', title: 'New', lastActivityAt: 2 })
    put('local_2.json', { cliSessionId: 'a', title: 'Old', lastActivityAt: 1 })
    expect((await createSessionReader(dir)()).get('a')?.title).toBe('New')
  })

  it('follows changes, and keeps what it knew while a file is half-written', async () => {
    const read = createSessionReader(dir)
    put('local_1.json', { cliSessionId: 'a', title: 'First' })
    expect((await read()).get('a')?.title).toBe('First')
    put('local_1.json', { cliSessionId: 'a', title: 'Renamed' })
    expect((await read()).get('a')?.title).toBe('Renamed')
    put('local_1.json', '{"cliSessionId":')
    expect((await read()).get('a')?.title).toBe('Renamed')
    fs.rmSync(path.join(org, 'local_1.json'))
    expect((await read()).size).toBe(0)
  })

  it('finds nothing without the app', async () => {
    expect((await createSessionReader(path.join(dir, 'nowhere'))()).size).toBe(0)
  })
})
