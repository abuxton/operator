// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { claudeDir, validateClaudeDir } from './config-dir'

let tmp: string
beforeEach(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-claude-dir-')) })
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }))

describe('claudeDir', () => {
  const home = path.join('/home', 'dev')
  it('takes the setting, then the environment, then the home folder', () => {
    expect(claudeDir({ setting: '/setting', env: '/env', home })).toBe('/setting')
    expect(claudeDir({ setting: ' ', env: '/env', home })).toBe('/env')
    expect(claudeDir({ setting: '', env: '', home })).toBe(path.join(home, '.claude'))
    expect(claudeDir({ home })).toBe(path.join(home, '.claude'))
  })
})

describe('validateClaudeDir', () => {
  it('accepts an existing absolute folder', async () => {
    expect(await validateClaudeDir(tmp)).toEqual({ ok: true, dir: path.resolve(tmp) })
  })

  it.each([
    ['a file', () => { const f = path.join(tmp, 'f'); fs.writeFileSync(f, ''); return f }],
    ['a relative path', () => 'relative/dir'],
    ['a missing path', () => path.join(tmp, 'missing')],
    ['a non-string', () => 42],
  ])('rejects %s', async (_label, make) => {
    const r = await validateClaudeDir(make())
    expect(r.ok).toBe(false)
  })
})
