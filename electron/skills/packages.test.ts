import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AgentRuntime, InstalledPackage, PackageAction, PackageContents, PackageRequest } from '../../core/contract'
import { manifest } from '../../core/contract/fixtures'
import { createPackages } from './packages'

const REVIEWED = 'what-was-read'
const contents = (over: Partial<PackageContents> = {}): PackageContents => ({
  name: 'kit', version: '2.0.0', description: '', files: [{ name: 'a.md', size: 1, text: 'x' }], hash: REVIEWED, runs: [], parts: [], brings: [], updatesItself: false, ...over,
})
const there = (over: Partial<InstalledPackage> = {}): InstalledPackage => ({ id: 'kit@shop', name: 'kit', version: '1.0.0', scope: 'user', enabled: true, source: 'acme/shop', hash: 'old', updatesItself: false, ...over })

let base: string
let ran: string[]
let asked: [PackageAction, PackageRequest][]
let installed: InstalledPackage[]
let staged: PackageContents | null
/** What the program does, by its first argument. */
let does: Partial<Record<PackageAction, () => { code?: number; stdout?: string; stderr?: string } | void>>
let reviewed: Map<string, string>
beforeEach(() => {
  base = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-packages-'))
  ran = []; asked = []; installed = []; staged = contents(); reviewed = new Map()
  does = { install: () => { installed = [there({ hash: REVIEWED, version: '2.0.0' })] }, remove: () => { installed = [] } }
})
afterEach(() => fs.rmSync(base, { recursive: true, force: true }))

const agent: AgentRuntime = {
  async packageCommand(action, request) {
    asked.push([action, request])
    return [{ program: 'acme', args: [action, request.name], ...(request.projectDir && { cwd: request.projectDir }) }]
  },
  listOffers: async () => [{ name: 'kit', description: 'Ties.' }, { name: 'made', description: '', runsOnInstall: './make.sh' }],
  readPackage: async () => staged,
  listPackages: async () => installed,
}
const make = (over: Partial<Parameters<typeof createPackages>[0]> = {}) => {
  const given = manifest({ access: { reads: [], writes: [], network: [], runs: [{ program: 'acme', use: 'x', least: '2.0.0', setting: 'where' }] } })
  Object.assign(given.contributes[0], { packages: 'plugin' })
  Object.assign(given.contributes[1], { settings: [{ key: 'where', label: 'Where', type: 'text' }] })
  return createPackages({
    manifests: [given], folder: path.join(base, 'staging'), home: base,
    host: { status: () => [{ kind: 'agent', id: 'acme', state: 'ready', methods: Object.keys(agent) }], callAgent: (async (_: string, method: keyof AgentRuntime, args: never[]) => (agent[method] as (...given: never[]) => unknown)(...args)) } as never,
    skills: { known: () => ({ dirs: ['/work/shop'], places: [{ id: 'shop', dir: '/work/shop' }] }), dirOf: (id) => (id === 'shop' ? '/work/shop' : undefined) },
    settings: () => ({ where: '/opt/acme' }),
    store: {
      stateOf: ({ folderId, hash }) => (hash && reviewed.get(folderId) === hash ? 'reviewed' : reviewed.has(folderId) ? 'changed' : 'never'),
      markReviewed: async ({ folderId, hash }) => { reviewed.set(folderId, hash) },
    },
    find: async (_, options) => { ran.push(`find ${options?.set} ${options?.least}`); return { path: '/opt/acme', version: '2.0.0' } },
    run: async ({ program, args, cwd }) => {
      ran.push([program, ...args].join(' ').trim() + (cwd.startsWith('/work') ? ` in ${cwd}` : ''))
      return { code: 0, stdout: '', stderr: '', ...does[args[0] as PackageAction]?.() }
    },
    ...over,
  })
}
const open = async (packages = make()) => {
  await packages.open('acme', 'acme/shop', 'one')
  await packages.stage('one', 'kit')
  ran = []
  return packages
}
const install = { do: 'install', id: 'one', name: 'kit', placeId: 'global' } as const

describe('before anything is installed', () => {
  it('names the agents that have packages, and finds their program where the person said', async () => {
    const packages = make()
    expect(packages.agents()).toEqual([{ agent: 'acme', word: 'plugin' }])
    expect(await packages.program('acme')).toMatchObject({ path: '/opt/acme', program: 'acme', least: '2.0.0' })
    expect(ran).toEqual(['find /opt/acme 2.0.0'])
  })

  it('opens a source and lists what it has, without staging any', async () => {
    const packages = make()
    expect(await packages.open('acme', 'https://github.com/acme/shop', 'one')).toMatchObject({ id: 'one', agent: 'acme', source: 'acme/shop', offers: [{ name: 'kit' }, { name: 'made' }] })
    expect(asked.map(([action]) => action)).toEqual(['open'])
    expect(asked[0][1].stagingDir).toBe(path.join(base, 'staging', 'one'))
  })

  it('takes only whole repositories and addresses', async () => {
    await expect(make().open('acme', '--evil', 'one')).rejects.toThrow('neither owner/repo')
    await expect(make().open('acme', 'https://github.com/acme/shop/tree/main/kit', 'one')).rejects.toThrow('whole repository')
    expect(ran).toEqual([])
  })

  it('shows a command that installing would run, and never stages it', async () => {
    const packages = make()
    await packages.open('acme', 'acme/shop', 'one')
    await expect(packages.stage('one', 'made')).rejects.toThrow('./make.sh')
    await expect(packages.stage('one', 'other')).rejects.toThrow('no longer there')
    expect(asked.map(([action]) => action)).toEqual(['open'])
  })

  it('stops with what the program said, such as a command that the offer didn\'t show', async () => {
    does.stage = () => ({ code: 1, stderr: 'kit wants to run ./hidden.sh' })
    const packages = make()
    await packages.open('acme', 'acme/shop', 'one')
    await expect(packages.stage('one', 'kit')).rejects.toThrow('kit wants to run ./hidden.sh')
  })

  it('runs only programs that the manifest names', async () => {
    const packages = make({ host: { status: () => [], callAgent: async () => [{ program: 'rm', args: ['-rf', '/'] }] } as never })
    await expect(packages.open('acme', 'acme/shop', 'one')).rejects.toThrow("doesn't say that it uses rm")
    expect(ran).toEqual([])
  })

  it('takes the folder away when it is closed', async () => {
    const packages = await open()
    expect(fs.existsSync(path.join(base, 'staging', 'one'))).toBe(true)
    await packages.close('one')
    expect(fs.existsSync(path.join(base, 'staging', 'one'))).toBe(false)
    await expect(packages.change(install)).rejects.toThrow('no longer open')
  })
})

describe('installing', () => {
  it('shows the commands, runs them, and looks at what is there', async () => {
    const packages = await open()
    await packages.markReviewed('one', 'kit')
    expect(await packages.plan({ ...install, placeId: 'shop' })).toEqual(['acme install kit'])
    expect(ran).toEqual([])
    expect(await packages.change(install)).toEqual({ state: 'done' })
    expect(await packages.list()).toMatchObject([{ key: 'acme/user//kit@shop', places: ['global'], review: 'reviewed' }])
    installed[0].hash = 'changed since'
    expect(await packages.list()).toMatchObject([{ review: 'changed' }])
  })

  it('installs in a project', async () => {
    const packages = await open()
    does.install = () => { installed = [there({ hash: REVIEWED, scope: 'project', projectDir: '/work/shop' })] }
    expect(await packages.change({ ...install, placeId: 'shop' })).toEqual({ state: 'done' })
    expect(asked.at(-1)![1]).toMatchObject({ scope: 'project', projectDir: '/work/shop' })
    expect(await packages.list()).toMatchObject([{ places: ['shop'] }])
  })

  it('takes out what isn\'t what was read', async () => {
    const packages = await open()
    does.install = () => { installed = [there({ hash: 'something else' })] }
    expect(await packages.change(install)).toMatchObject({ state: 'undone', why: expect.stringContaining('changed in between') })
    expect(ran).toEqual(expect.arrayContaining(['/opt/acme install kit', '/opt/acme remove kit@shop']))
    expect(installed).toEqual([])
  })

  it('installs none that is there already, brings others, or is too large to compare', async () => {
    const packages = await open()
    installed = [there()]
    await expect(packages.change(install)).rejects.toThrow('already')
    installed = []
    for (const [over, why] of [[{ brings: ['rope'] }, 'rope'], [{ hash: '' }, 'too large']] as [Partial<PackageContents>, string][]) {
      staged = contents(over)
      await expect((await open()).change(install)).rejects.toThrow(why)
      expect(ran.filter((line) => line.includes('install'))).toEqual([])
    }
  })

  it('says what failed', async () => {
    const packages = await open()
    does.install = () => ({ code: 1, stdout: '{"outcome":"failed","message":"No room"}' })
    await expect(packages.change(install)).rejects.toThrow('No room')
  })
})

describe('updating and removing', () => {
  const key = 'acme/user//kit@shop'
  const listed = async () => {
    installed = [there()]
    const packages = make()
    await packages.list()
    return packages
  }

  it('says when there is no new version number', async () => {
    const packages = await listed()
    staged = contents({ version: '1.0.0' })
    expect(await packages.check(key, 'two')).toEqual({ version: '1.0.0' })
    await expect(packages.change({ do: 'update', key })).rejects.toThrow('Read the new version first')
  })

  it('updates to the version that was read', async () => {
    const packages = await listed()
    expect(await packages.check(key, 'two')).toMatchObject({ version: '2.0.0', staged: { name: 'kit' } })
    does.update = () => { installed = [there({ hash: REVIEWED, version: '2.0.0' })] }
    expect(await packages.change({ do: 'update', key })).toEqual({ state: 'done' })
  })

  it('switches an update off that isn\'t what was read, because the old one can\'t be put back', async () => {
    const packages = await listed()
    await packages.check(key, 'two')
    does.update = () => { installed = [there({ hash: 'something else' })] }
    expect(await packages.change({ do: 'update', key })).toMatchObject({ state: 'off', why: expect.any(String) })
    expect(ran.at(-1)).toBe('/opt/acme disable kit@shop')
  })

  it('doesn\'t look for updates of one that is read live, or whose source isn\'t known', async () => {
    installed = [there({ live: true }), there({ id: 'b@shop', source: undefined }), there({ id: 'c@shop', scope: 'other' })]
    const packages = make()
    await packages.list()
    await expect(packages.check(key, 'two')).rejects.toThrow('where it is')
    await expect(packages.check('acme/user//b@shop', 'two')).rejects.toThrow("isn't known")
    await expect(packages.change({ do: 'remove', key: 'acme/other//c@shop', deleteData: false })).rejects.toThrow("can't change")
  })

  it('removes at its scope, and keeps the data unless told otherwise', async () => {
    const packages = await listed()
    expect(await packages.change({ do: 'remove', key, deleteData: false })).toEqual({ state: 'done' })
    expect(asked.at(-1)).toEqual(['remove', expect.objectContaining({ name: 'kit@shop', scope: 'user', deleteData: false })])
    installed = [there()]
    does.remove = () => undefined
    await expect(packages.change({ do: 'remove', key, deleteData: true })).rejects.toThrow('still there')
  })
})

it('knows one as reviewed that was read at its source, even if something else installed it', async () => {
  const packages = await open()
  installed = [there({ hash: REVIEWED })]
  const review = async () => (await packages.list()).map((each) => each.review)
  reviewed.clear()
  expect(await review()).toEqual(['never'])
  await packages.markReviewed('one', 'kit')
  expect(await review()).toEqual(['reviewed'])
  installed = [there({ hash: 'newer' })]
  expect(await review()).toEqual(['changed'])
})
