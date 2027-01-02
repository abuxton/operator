// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { liveClaudeSessions } from './files'

let tmp: string
beforeEach(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-claude-files-')) })
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }))

describe('liveClaudeSessions', () => {
  it('returns ids whose pid is alive, skipping dead pids and corrupt files', async () => {
    const dir = path.join(tmp, 'sessions')
    fs.mkdirSync(dir)
    fs.writeFileSync(path.join(dir, '1.json'), JSON.stringify({ pid: 1, sessionId: 'live-id', peerToken: 'secret' }))
    fs.writeFileSync(path.join(dir, '2.json'), JSON.stringify({ pid: 2, sessionId: 'dead-id' }))
    fs.writeFileSync(path.join(dir, '3.json'), '{bad')
    fs.writeFileSync(path.join(dir, '4.key'), 'not json')
    const ids = await liveClaudeSessions(dir, (pid) => pid === 1)
    expect([...ids!]).toEqual([['live-id', undefined]])
  })

  it('ignores a file from before the computer started, whose pid may be another program by now', async () => {
    const file = path.join(tmp, '7.json')
    fs.writeFileSync(file, JSON.stringify({ pid: 7, sessionId: 'old-id' }))
    const before = new Date(Date.now() - os.uptime() * 1000 - 3_600_000)
    fs.utimesSync(file, before, before)
    expect([...(await liveClaudeSessions(tmp, () => true))!]).toEqual([])
  })

  it('returns null when the folder is missing', async () => {
    expect(await liveClaudeSessions(path.join(tmp, 'nope'), () => true)).toBeNull()
  })
})
