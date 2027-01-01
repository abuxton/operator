import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createChanger } from './change'
import type { SkillsCli } from './cli'
import { folderOf, readLock } from './locks'

// What doesn't need the real tool. The rest is in real-tool.test.ts.
let base: string
const at = (...parts: string[]) => path.join(base, ...parts)
beforeEach(() => { base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'operator-change-'))) })
afterEach(() => fs.rmSync(base, { recursive: true, force: true }))

const agents = [
  { id: 'acme', projectSkillsDir: '.acme/skills', globalSkillsDir: '/home/demo/.acme/skills', universal: false },
  { id: 'other', projectSkillsDir: '.agents/skills', globalSkillsDir: '/elsewhere', universal: true },
  { id: 'here-only', projectSkillsDir: 'x/skills', universal: false },
]
function create(run: SkillsCli['run'] = vi.fn()) {
  const trash = vi.fn(async (folder: string) => fs.rmSync(folder, { recursive: true }))
  return { trash, changer: createChanger({ cli: { run, agents: async () => agents }, folder: at('copies'), home: '/home/demo', env: {}, trash }) }
}

it('says which folders change', async () => {
  const { changer } = create()
  const project = { projectDir: at('shop') }
  expect(await changer.foldersFor(['acme'], project)).toEqual([at('shop/.acme/skills')])
  expect(await changer.foldersFor(['acme', 'other'], project)).toEqual([at('shop/.agents/skills'), at('shop/.acme/skills')])
  expect(await changer.foldersFor(['other'], {})).toEqual([path.join('/home/demo', '.agents/skills')])
  await expect(changer.foldersFor(['here-only'], {})).rejects.toThrow('here-only')
  await expect(changer.foldersFor(['nobody'], project)).rejects.toThrow('nobody')
})

it('refuses a skill that can\'t be compared', async () => {
  await expect(create().changer.install([{ id: 'one', hash: '' }], { kind: 'github', source: 'a/b' }, ['acme'], { projectDir: base })).rejects.toThrow('too large')
})

it.skipIf(process.platform === 'win32')('puts a skill without a list in the bin, and of a link only the link', async () => {
  fs.mkdirSync(at('mine/one'), { recursive: true })
  fs.mkdirSync(at('skills'))
  fs.symlinkSync(at('mine/one'), at('skills/one'))
  const run = vi.fn()
  const { changer, trash } = create(run)
  await changer.remove('one', [at('skills/one')], { projectDir: base })
  expect([fs.existsSync(at('skills/one')), fs.existsSync(at('mine/one')), trash.mock.calls.length]).toEqual([false, true, 0])
  await changer.remove('one', [at('mine/one')], { projectDir: base })
  expect(trash).toHaveBeenCalledWith(at('mine/one'))
  expect(run).not.toHaveBeenCalled()
})

describe.skipIf(process.platform === 'win32')('with another skill of the same name', () => {
  const write = (folder: string, words: string) => {
    fs.mkdirSync(at(folder), { recursive: true })
    fs.writeFileSync(at(folder, 'SKILL.md'), `---\nname: one\ndescription: Does one.\n---\n${words}\n`)
  }
  const list = { version: 1, skills: { one: { source: 'a/b', sourceType: 'github' }, two: { source: 'a/b', sourceType: 'github' } } }
  beforeEach(() => {
    write('.agents/skills/one', 'Fetched.')
    write('.acme/skills/one', 'Mine.')
    fs.mkdirSync(at('x/skills'), { recursive: true })
    fs.symlinkSync(at('.agents/skills/one'), at('x/skills/one'))
  })

  it('tells the two apart', async () => {
    const { changer } = create()
    expect(await changer.existing(at('.agents/skills/one'), agents, { projectDir: base })).toEqual({ same: [at('.agents/skills/one'), at('x/skills/one')], others: [at('.acme/skills/one')] })
    expect(await changer.existing(at('.acme/skills/one'), agents, { projectDir: base })).toEqual({ same: [at('.acme/skills/one')], others: [at('.agents/skills/one'), at('x/skills/one')] })
    write('.acme/skills/one', 'Fetched.')
    expect((await changer.existing(at('.acme/skills/one'), agents, { projectDir: base })).others).toEqual([])
  })

  it.each([['with', true], ['without', false]])('removes one and leaves the other, %s a list of the tool', async (_how, listed) => {
    if (listed) fs.writeFileSync(at('skills-lock.json'), JSON.stringify(list))
    const run = vi.fn()
    const { changer, trash } = create(run)
    const { same, others } = await changer.existing(at('.agents/skills/one'), agents, { projectDir: base })
    await changer.remove('one', same, { projectDir: base }, others.length > 0)
    expect(fs.readFileSync(at('.acme/skills/one/SKILL.md'), 'utf8')).toContain('Mine.')
    expect([fs.existsSync(at('.agents/skills/one')), fs.readdirSync(at('x/skills'))]).toEqual([false, []])
    // The tool would delete both, and for good.
    expect(run).not.toHaveBeenCalled()
    expect(trash.mock.calls).toEqual([[at('.agents/skills/one')]])
    if (listed) expect([...(await readLock(at('skills-lock.json'))).keys()]).toEqual(['two'])
  })
})

it('makes one change at a time, also after one that failed', async () => {
  const order: string[] = []
  const run = vi.fn(async (action: { do: string }) => {
    order.push(`${action.do} starts`)
    await new Promise((done) => setTimeout(done, 20))
    order.push(`${action.do} ends`)
    throw new Error('no network')
  }) as unknown as SkillsCli['run']
  const { changer } = create(run)
  const skill = { id: 'one', hash: 'a' }
  const both = await Promise.allSettled([changer.install([skill], { kind: 'github', source: 'a/b' }, ['acme'], { projectDir: base }), changer.update(skill, [], { projectDir: base })])
  expect(both.map(({ status }) => status)).toEqual(['rejected', 'rejected'])
  expect(order).toEqual(['add starts', 'add ends', 'update starts', 'update ends'])
  expect(fs.readdirSync(base).filter((name) => name !== 'copies')).toEqual([])
})

it('reads a lock file by folder names, and stops at one that is broken', async () => {
  expect(folderOf('Best Practices: Two!')).toBe('best-practices-two')
  fs.writeFileSync(at('lock.json'), JSON.stringify({ version: 2, skills: { 'Best Practices': { source: 'a/b', sourceType: 'github', commit: 'abc' }, odd: 4 } }))
  expect([...await readLock(at('lock.json'))]).toEqual([['best-practices', expect.objectContaining({ name: 'Best Practices', commit: 'abc' })]])
  expect((await readLock(at('none.json'))).size).toBe(0)
  fs.writeFileSync(at('lock.json'), '<<<<<<< HEAD')
  await expect(readLock(at('lock.json'))).rejects.toThrow("can't be read")
})
