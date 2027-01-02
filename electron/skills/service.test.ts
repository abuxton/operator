import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { PluginManifest, SkillDef } from '../../core/contract'
import type { Staged } from '../../core/staging'
import type { Changer } from './change'
import { createInstaller } from './service'
import type { Stager } from './stage'

let base: string
const at = (...parts: string[]) => path.join(base, ...parts)
beforeEach(() => {
  base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'operator-service-')))
  fs.mkdirSync(at('shop'))
})
afterEach(() => fs.rmSync(base, { recursive: true, force: true }))

const agent = (id: string, skillsId?: string) => ({ contributes: [{ kind: 'agent', id, skillsId }] }) as unknown as PluginManifest
const staged = { id: 's', source: { kind: 'github', source: 'acme/kit' }, skills: [{ id: 'one', hash: 'h' }, { id: 'two', hash: 'h' }], leftOut: [] } as unknown as Staged
const def = (over: Partial<SkillDef> = {}) => ({ folder: at('shop/.acme/skills/one'), scope: 'project', projectDir: at('shop'), removable: true, ...over }) as SkillDef

function create(skill = def(), others: string[] = []) {
  const changer = {
    foldersFor: vi.fn(async (ids: string[]) => ids.map((id) => (id === 'loner' ? '/own' : '/shared'))),
    taken: vi.fn(async () => ({ two: 'other' })),
    existing: vi.fn(async () => ({ same: [at('shop/.acme/skills/one'), at('shop/.agents/skills/one')], others })),
    install: vi.fn(async () => []), update: vi.fn(async () => ({ id: 'one', state: 'done' })), check: vi.fn(async () => [] as unknown[]), remove: vi.fn(async () => undefined),
  }
  const stager = { stage: vi.fn(async () => staged), get: () => staged }
  const installer = createInstaller({
    manifests: [agent('a', 'acme'), agent('b', 'bolt'), agent('c', 'loner'), agent('d')],
    skills: { defOf: () => skill, dirOf: (id: string) => (id === 'global' ? undefined : at('shop')), list: vi.fn() },
    cli: { agents: async () => [] }, stager: stager as unknown as Stager, changer: changer as unknown as Changer, home: at('home'), env: {},
  })
  return { installer, changer, stager }
}
const lock = (entry: object) => fs.writeFileSync(at('shop/skills-lock.json'), JSON.stringify({ version: 1, skills: { one: entry } }))

it('offers only agents that the tool knows', () => {
  expect(create().installer.agents()).toEqual(['a', 'b', 'c'])
})

it('fetches nothing for a source that it refuses', async () => {
  const { installer, stager } = create()
  await expect(installer.open('--global', 'x')).rejects.toThrow()
  expect(stager.stage).not.toHaveBeenCalled()
  await installer.open('acme/kit', 'x')
  expect(stager.stage).toHaveBeenCalledWith({ kind: 'github', source: 'acme/kit' }, 'x')
})

it('says what installing would touch, and who else gets it', async () => {
  const { installer } = create()
  expect(await installer.plan('s', ['a'], 'shop')).toEqual({ taken: { two: 'other' }, folders: ['/shared'], list: at('shop/skills-lock.json'), also: ['b'] })
  expect(await installer.plan('s', [], 'shop')).toMatchObject({ taken: {}, folders: [] })
  await expect(installer.plan('s', ['d'], 'shop')).rejects.toThrow("can't install skills for d")
})

it('shows the command that it runs', async () => {
  const { installer, changer } = create()
  expect(installer.command('s', ['one'], ['a'], 'shop')).toMatch(/^npx -y skills@\S+ add acme\/kit --skill one -a acme -p /)
  expect(installer.command('s', ['one'], ['a'], 'global')).toContain(' -g ')
  await installer.install('s', ['one'], ['a'], 'shop')
  expect(changer.install).toHaveBeenCalledWith([staged.skills[0]], staged.source, ['acme'], { projectDir: at('shop') })
  expect(() => installer.install('s', ['gone'], ['a'], 'shop')).toThrow('no longer there')
})

it('knows where an installed skill came from', async () => {
  lock({ source: 'acme/kit', sourceType: 'github', skillPath: 'skills/one/SKILL.md', computedHash: 'x' })
  expect(await create().installer.origin('k')).toMatchObject({
    id: 'one', from: 'acme/kit', source: { kind: 'github', source: 'acme/kit' }, canUpdate: true,
    links: { repository: 'https://github.com/acme/kit', folder: 'https://github.com/acme/kit/tree/HEAD/skills/one' },
    folders: [at('shop/.acme/skills/one'), at('shop/.agents/skills/one')],
  })
  lock({ source: '../kit', sourceType: 'local', computedHash: 'x' })
  expect(await create().installer.origin('k')).toMatchObject({ source: { kind: 'folder', source: at('kit') }, canUpdate: false, links: null })
  lock({ source: 'acme/kit', ref: 'next', sourceType: 'github', computedHash: 'x' })
  expect((await create().installer.origin('k')).source).toEqual({ kind: 'github', source: 'https://github.com/acme/kit/tree/next' })
})

it("doesn't make up a source", async () => {
  expect(await create().installer.origin('k')).toMatchObject({ source: null, links: null, canUpdate: false })
  lock({ source: 'somewhere', sourceType: 'well-known', computedHash: 'x' })
  expect(await create().installer.origin('k')).toMatchObject({ source: null, from: 'somewhere', canUpdate: false })
})

it('puts the answer about an update in its own words', async () => {
  const { installer, changer } = create()
  const answer = (found: object) => { changer.check.mockResolvedValueOnce([found]); return installer.check('k') }
  expect(await answer({ name: 'one', status: 'outdated', modified: true })).toEqual({ state: 'available', changedHere: true })
  expect(await answer({ name: 'one', status: 'modified' })).toEqual({ state: 'current', changedHere: true })
  expect(await answer({ name: 'one', status: 'skipped', reason: 'Local path' })).toEqual({ state: 'unknown', changedHere: false, why: 'Local path' })
  expect(await installer.check('k')).toMatchObject({ state: 'unknown' })
})

it('removes it from every folder, and only when it is the person\'s own', async () => {
  const mine = create()
  await mine.installer.remove('k')
  expect(mine.changer.remove).toHaveBeenCalledWith('one', [at('shop/.acme/skills/one'), at('shop/.agents/skills/one')], { projectDir: at('shop') }, false)
  const theirs = create(def({ scope: 'plugin', removable: false }))
  await expect(theirs.installer.remove('k')).rejects.toThrow("can't remove")
  expect(theirs.changer.remove).not.toHaveBeenCalled()
})

it('says so when another skill has the name, and then updates neither', async () => {
  lock({ source: 'acme/kit', sourceType: 'github', computedHash: 'x' })
  const { installer, changer } = create(def(), ['/mine/one'])
  expect(await installer.origin('k')).toMatchObject({ from: 'acme/kit', canUpdate: false, others: ['/mine/one'] })
  await expect(installer.update('k', 's')).rejects.toThrow('/mine/one')
  expect(changer.update).not.toHaveBeenCalled()
  await installer.remove('k')
  expect(changer.remove).toHaveBeenCalledWith('one', expect.any(Array), expect.any(Object), true)
})
