import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { backUp } from './backup'

let base: string
const at = (...parts: string[]) => path.join(base, ...parts)
beforeEach(() => { base = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-backup-')) })
afterEach(() => fs.rmSync(base, { recursive: true, force: true }))
const write = (file: string, text: string) => { fs.mkdirSync(path.dirname(at(file)), { recursive: true }); fs.writeFileSync(at(file), text) }

it('puts back what was there, and takes away what is new', async () => {
  write('skills/a/SKILL.md', 'old')
  write('lock.json', '{ }')
  const backup = await backUp([at('skills/a'), at('.continue/skills/b'), at('lock.json')], at('copies'))
  write('skills/a/SKILL.md', 'new')
  write('skills/a/more.txt', 'new')
  write('.continue/skills/b/SKILL.md', 'new')
  fs.rmSync(at('lock.json'))
  await backup.restore()
  await backup.drop()
  expect(fs.readdirSync(base).sort()).toEqual(['lock.json', 'skills'])
  expect(fs.readdirSync(at('skills/a'))).toEqual(['SKILL.md'])
  expect(fs.readFileSync(at('skills/a/SKILL.md'), 'utf8')).toBe('old')
})

it('puts back one alone, and keeps a folder that something else uses by now', async () => {
  const backup = await backUp([at('.continue/skills/a'), at('.continue/skills/b')], at('copies'))
  write('.continue/skills/a/SKILL.md', 'new')
  write('.continue/skills/b/SKILL.md', 'new')
  await backup.restore(at('.continue/skills/a'))
  expect(fs.readdirSync(at('.continue/skills'))).toEqual(['b'])
})

// Not every Windows account may make a link.
it.skipIf(process.platform === 'win32')('keeps a link as a link, also one that leads nowhere', async () => {
  write('real/SKILL.md', 'x')
  fs.symlinkSync('real', at('link'))
  fs.symlinkSync('gone', at('broken'))
  const backup = await backUp([at('link'), at('broken')], at('copies'))
  fs.rmSync(at('link'))
  write('link/SKILL.md', 'new')
  fs.rmSync(at('broken'))
  await backup.restore()
  expect([fs.readlinkSync(at('link')), fs.readlinkSync(at('broken'))]).toEqual(['real', 'gone'])
  expect(fs.readFileSync(at('real/SKILL.md'), 'utf8')).toBe('x')
})
