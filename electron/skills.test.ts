import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { PluginManifest } from '../core/contract'
import { skillsFrom, type SkillSource } from '../core/skill-folders'
import type { HostManager } from './plugins/host-manager'
import { openSkillStore, type SkillStore } from './skill-store'
import { createSkills } from './skills'

let base: string
let store: SkillStore
let cwds: string[]
let states: Record<string, object>
let sources: Record<string, SkillSource[]>
const log = vi.fn()
const at = (...parts: string[]) => path.join(base, ...parts)

beforeEach(async () => {
  base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'operator-skills-')))
  store = await openSkillStore(at('skills.json'))
  cwds = []
  states = {}
  sources = { acme: [], other: [] }
  for (const dir of ['home', 'web/.git', 'web/app', 'loose/notes']) fs.mkdirSync(at(dir), { recursive: true })
})
afterEach(() => fs.rmSync(base, { recursive: true, force: true }))

const put = (folder: string, body = 'Steps.') => {
  fs.mkdirSync(at(folder), { recursive: true })
  fs.writeFileSync(at(folder, 'SKILL.md'), `---\nname: ${path.basename(folder)}\ndescription: Does it.\n---\n${body}\n`)
}
const manifest = (id: string, more = {}) => ({ id, contributes: [{ kind: 'agent', id, ...more }] }) as unknown as PluginManifest

function create(manifests = [manifest('acme'), manifest('other')]) {
  const agents = new Map(manifests.map(({ id }) => [id, skillsFrom(async () => sources[id])]))
  const callAgent = vi.fn(async (id: string, method: 'listSkills' | 'readSkillFile', args: unknown[]) => (agents.get(id)![method] as (...args: unknown[]) => unknown)(...args))
  const host = {
    log, callAgent,
    status: () => manifests.map(({ id }) => ({ kind: 'agent', id, state: 'ready', methods: ['listSkills', 'readSkillFile'], ...states[id] })),
  } as unknown as HostManager
  return { callAgent, ...createSkills({ manifests, host, sessions: () => cwds.map((cwd) => ({ cwd })), store, home: at('home') }) }
}

it('lists the projects that sessions ran in by their repository, and never the home folder or one that is gone', async () => {
  cwds = [at('web/app'), at('home'), at('gone'), at('web'), at('loose/notes')]
  const { places } = await create().list()
  expect(places).toMatchObject([
    { id: 'global', sessions: 0 }, { name: 'web', dir: at('web'), sessions: 2, added: false }, { name: 'notes', dir: at('loose/notes'), sessions: 1 },
  ])
})

it('puts each skill where it works, and gives two agents that share one the same folder', async () => {
  cwds = [at('web/app'), at('loose/notes')]
  for (const folder of ['own/a', 'web/app/skills/b', 'loose/skills/c']) put(folder)
  sources.acme = [
    { dir: at('own'), scope: 'user' }, { dir: at('web/app/skills'), scope: 'project', projectDir: at('web/app') },
    { dir: at('loose/skills'), scope: 'project', projectDir: at('loose') },
  ]
  sources.other = [{ dir: at('web/app/skills'), scope: 'project', projectDir: at('web/app') }]
  const { places, skills } = await create().list()
  const named = (id: string) => places.find((place) => place.id === id)!.name
  expect(skills.map(({ agent, name, places: where }) => [agent, name, ...where.map(named)])).toEqual([
    ['acme', 'a', 'GLOBAL'], ['acme', 'b', 'web'], ['acme', 'c', 'notes'], ['other', 'b', 'web'],
  ])
  expect(skills[3].folderId).toBe(skills[1].folderId)
  expect(new Set(skills.map(({ key }) => key)).size).toBe(4)
})

it("doesn't count a repository's skills for the folder that it is in", async () => {
  cwds = [at('code'), at('code/shop'), at('code/plain')]
  for (const dir of ['code/shop/.git', 'code/plain']) fs.mkdirSync(at(dir), { recursive: true })
  for (const folder of ['code/skills/a', 'code/shop/skills/b', 'code/other/skills/c']) put(folder)
  fs.mkdirSync(at('code/other/.git'))
  sources.acme = ['code', 'code/shop', 'code/other'].map((dir) => ({ dir: at(dir, 'skills'), scope: 'project', projectDir: at(dir) }))
  const { places, skills } = await create().list()
  const named = (id: string) => places.find((place) => place.id === id)!.name
  // A folder without a repository has those above it too.
  expect(skills.map(({ name, places: where }) => [name, ...where.map(named)])).toEqual([['a', 'code', 'plain'], ['b', 'shop'], ['c', 'other']])
})

it('gives a project that only the plugin knows a place', async () => {
  put('own/a')
  cwds = ['/invented/shop/app']
  sources.acme = [{ dir: at('own'), scope: 'project', projectDir: '/invented/shop' }]
  expect((await create().list()).places[1]).toMatchObject({ name: 'shop', sessions: 1 })
})

it('says which agents have no skills, don\'t say, are starting, failed or are off', async () => {
  const names = ['none', 'unknown', 'starting', 'failed', 'off', 'broken']
  sources = Object.fromEntries(names.map((name) => [name, []]))
  states = { unknown: { methods: [] }, starting: { state: 'starting' }, failed: { state: 'failed', reason: 'It stopped' }, off: { state: 'disabled' } }
  const skills = create(names.map((name) => manifest(name, name === 'none' ? { noSkills: true } : {})))
  skills.callAgent.mockRejectedValue(new Error('It took too long'))
  expect((await skills.list()).agents).toEqual([
    { id: 'none', state: 'none' }, { id: 'unknown', state: 'unknown' }, { id: 'starting', state: 'starting' },
    { id: 'failed', state: 'failed', reason: 'It stopped' }, { id: 'broken', state: 'failed', reason: 'It took too long' },
  ])
})

it('counts what is worth reading, and reads a skill\'s files again only when they change', async () => {
  put('own/a', '!`date`')
  put('plugin/a')
  sources.acme = [{ dir: at('own'), scope: 'user' }, { dir: at('plugin'), scope: 'plugin', pluginName: 'kit' }]
  const skills = create()
  expect((await skills.list()).skills.map(({ facts }) => facts)).toEqual([2, 1])
  const reads = () => skills.callAgent.mock.calls.filter(([, method]) => method === 'readSkillFile').length
  const before = reads()
  await skills.list()
  expect(reads()).toBe(before)
  put('own/a', 'Nothing of note here.')
  expect((await skills.list()).skills.map(({ facts }) => facts)).toEqual([1, 1])
})

it("says so when a skill's files can't be read, which isn't the same as finding nothing", async () => {
  put('own/a')
  sources.acme = [{ dir: at('own'), scope: 'user' }]
  const skills = create()
  const answer = skills.callAgent.getMockImplementation()!
  skills.callAgent.mockImplementation(async (id, method, args) => { if (method === 'readSkillFile') throw new Error('no'); return answer(id, method, args) })
  expect((await skills.list()).skills).toMatchObject([{ facts: null }])
  skills.callAgent.mockImplementation(answer)
  expect((await skills.list()).skills).toMatchObject([{ facts: 0 }])
})

it('opens a skill, and remembers a review until the skill changes', async () => {
  put('own/a', '!`date`')
  sources.acme = [{ dir: at('own'), scope: 'user' }]
  const skills = create()
  const { key } = (await skills.list()).skills[0]
  const detail = await skills.detail(key)
  expect(detail).toMatchObject({ facts: [{ kind: 'runs-on-load', file: 'SKILL.md', line: 5, detail: 'date' }], files: [{ name: 'SKILL.md', text: expect.stringContaining('!`date`'), size: expect.any(Number) }] })
  await skills.markReviewed(key, detail.hash)
  expect((await skills.list()).skills[0].review).toBe('reviewed')
  put('own/a', 'Something else.')
  expect((await skills.list()).skills[0].review).toBe('changed')
  await expect(skills.detail('acme/gone')).rejects.toThrow('no longer there')
})

it('adds a project by hand, but not the home folder, and takes it away again', async () => {
  const skills = create()
  await skills.addProject(at('web/app'))
  const place = (await skills.list()).places[1]
  expect(place).toMatchObject({ name: 'web', added: true, sessions: 0 })
  expect(() => skills.addProject(at('home'))).toThrow('global')
  await skills.removeProject(place.id)
  expect((await skills.list()).places).toHaveLength(1)
})
