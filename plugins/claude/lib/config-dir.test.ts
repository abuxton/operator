// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { claudeDir } from './config-dir'

describe('claudeDir', () => {
  const home = path.join('/home', 'dev')
  it('takes the setting, then the environment, then the home folder', () => {
    expect(claudeDir({ setting: '/setting', env: '/env', home })).toBe('/setting')
    expect(claudeDir({ setting: ' ', env: '/env', home })).toBe('/env')
    expect(claudeDir({ setting: '', env: '', home })).toBe(path.join(home, '.claude'))
    expect(claudeDir({ home })).toBe(path.join(home, '.claude'))
  })
})
