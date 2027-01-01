import { chmod, lstat, mkdir, mkdtemp, readdir, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG, type ReadConfig } from '../core/config'
import { openConfig, SETTLE_WRITES_MS, type ConfigStore } from './config-store'

let root: string
let dir: string
let file: string
const open: ConfigStore[] = []

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'operator-'))
  dir = path.join(root, 'config')
  file = path.join(dir, 'config.json')
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(async () => {
  open.splice(0).forEach((store) => store.close())
  vi.restoreAllMocks()
  await rm(root, { recursive: true })
})

async function start(contents?: string, options?: Parameters<typeof openConfig>[1]) {
  if (contents !== undefined) {
    await mkdir(dir, { recursive: true })
    await writeFile(file, contents)
  }
  const store = await openConfig(dir, options)
  open.push(store)
  const seen: ReadConfig[] = []
  store.onChange((_before, after) => seen.push(after))
  return { store, seen }
}
const text = () => readFile(file, 'utf8')
const json = async () => JSON.parse(await text())
const settled = () => wait(SETTLE_WRITES_MS * 2.5)

describe('at the start', () => {
  it('makes a nearly empty file, and the two that explain it', async () => {
    const { store } = await start()
    expect(await json()).toEqual({ $schema: './config.schema.json' })
    expect(store.get()).toEqual(DEFAULT_CONFIG)
    expect(store.status()).toEqual({ locked: undefined, problems: [] })
    expect((await readdir(dir)).sort()).toEqual(['config.defaults.json', 'config.json', 'config.schema.json'])
    expect(JSON.parse(await readFile(path.join(dir, 'config.defaults.json'), 'utf8')).glow.default).toBe(60)
  })

  it('leaves a broken file alone, says where the mistake is, and saves nothing until it is fixed', async () => {
    const broken = '{\n  "glow": 5,\n}\n'
    const { store } = await start(broken)
    expect(store.get()).toEqual(DEFAULT_CONFIG)
    expect(store.status().locked).toBe('config.json has a mistake on line 2, so the defaults are in use. Fix it to save changes here.')
    await expect(store.set({ glow: 9 })).rejects.toThrow('line 2')
    expect(await text()).toBe(broken)
    await writeFile(file, '{ "glow": 5 }')
    await store.set({ rain: false })
    expect(await json()).toEqual({ glow: 5, rain: false })
    expect(store.status().locked).toBeUndefined()
  })

  it('starts with a file that is only for reading, and says why it saves nothing', async () => {
    await mkdir(dir)
    await writeFile(file, '{ "glow": 5 }')
    await chmod(file, 0o444)
    const { store } = await start()
    expect(store.get().glow).toBe(5)
    await expect(store.set({ glow: 9 })).rejects.toThrow("config.json can't be changed, so settings are read-only.")
    await expect(store.reset()).rejects.toThrow("can't be changed")
    expect(await text()).toBe('{ "glow": 5 }')
  })

  it('starts when the folder cannot be made', async () => {
    await writeFile(dir, 'in the way')
    const { store } = await start()
    expect(store.get()).toEqual(DEFAULT_CONFIG)
    expect(store.status().locked).toContain("can't be changed")
  })

  it('uses settings that could not be moved, and does not make a file that would hide them', async () => {
    const { store } = await start(undefined, { unmoved: { glow: 5 } })
    expect(store.get().glow).toBe(5)
    await expect(text()).rejects.toThrow()
    await store.set({ rain: false })
    expect(await json()).toEqual({ glow: 5, rain: false })
  })
})

describe('saving', () => {
  it('changes only the named settings, and keeps order, indentation and unknown names', async () => {
    const { store, seen } = await start('{\n    "mine": 1,\n    "glow": 5,\n    "accent": "#ffb000"\n}\n')
    await store.set({ glow: 9 })
    expect(await text()).toBe('{\n    "mine": 1,\n    "glow": 9,\n    "accent": "#ffb000"\n}\n')
    await settled()
    expect(seen).toHaveLength(1)
  })

  it('removes a setting that goes back to its default', async () => {
    const { store } = await start('{ "glow": 5, "rain": false }')
    await store.set({ glow: 60, agentColors: {} })
    expect(await json()).toEqual({ rain: false })
  })

  it('keeps overlapping changes, and an edit made by hand between two of them', async () => {
    const { store } = await start('{}')
    await Promise.all([store.set({ glow: 5 }), store.setEnabled('demo', false)])
    await writeFile(file, JSON.stringify({ ...await json(), scale: 1.2 }))
    await store.set({ rain: false })
    expect(await json()).toEqual({ glow: 5, plugins: { off: ['demo'] }, scale: 1.2, rain: false })
    expect(store.get()).toMatchObject({ glow: 5, scale: 1.2, rain: false })
  })

  it('keeps what plugins are set to, and leaves nothing behind when it is undone', async () => {
    const { store } = await start('{}')
    await store.setEnabled('demo/cli', false)
    await store.setEnabled('demo/cli', false)
    await store.setValues('demo/cli', { prefix: 'x', quiet: false })
    expect(await json()).toEqual({ plugins: { off: ['demo/cli'], settings: { 'demo/cli': { prefix: 'x', quiet: false } } } })
    expect(store.plugins()).toEqual({ off: ['demo/cli'], settings: { 'demo/cli': { prefix: 'x', quiet: false } } })
    await store.setValues('demo/cli', { prefix: '' })
    expect(store.plugins().settings).toEqual({ 'demo/cli': { quiet: false } })
    await writeFile(file, '{ "plugins": { "settings": { "demo/cli": { "prefix": "x" } } } }')
    await store.setValues('demo/cli', { prefix: '' })
    await store.setEnabled('demo/cli', true)
    expect(await json()).toEqual({})
  })

  it.skipIf(process.platform === 'win32')('writes through a link, and follows the file it leads to', async () => {
    const dots = path.join(root, 'dots')
    await Promise.all([mkdir(dots), mkdir(dir)])
    await writeFile(path.join(dots, 'operator.json'), '{ "glow": 5 }')
    await symlink('../dots/operator.json', file)
    const { store, seen } = await start()
    await store.set({ rain: false })
    expect((await lstat(file)).isSymbolicLink()).toBe(true)
    expect(JSON.parse(await readFile(path.join(dots, 'operator.json'), 'utf8'))).toEqual({ glow: 5, rain: false })
    await writeFile(path.join(dots, 'operator.json'), '{ "glow": 7 }')
    await expect.poll(() => seen.at(-1)?.config.glow).toBe(7)
  })
})

describe('edits in the file', () => {
  it('reach a listener once, also when an editor replaces the file', async () => {
    const { seen } = await start('{}')
    await writeFile(file, '{ "accent": "#ffb000" }')
    await settled()
    expect(seen.map(({ config }) => config.accent)).toEqual(['#ffb000'])
    await writeFile(path.join(dir, 'config.json~'), '{ "accent": "#5ce1ff" }')
    await rename(path.join(dir, 'config.json~'), file)
    await settled()
    expect(seen.map(({ config }) => config.accent)).toEqual(['#ffb000', '#5ce1ff'])
  })

  it('never show a default while half of the file is written', async () => {
    const { store, seen } = await start('{ "glow": 5, "rain": false }')
    const told = vi.fn()
    store.onStatus(told)
    await writeFile(file, '{ "glow": 7,')
    await settled()
    expect(store.get().glow).toBe(5)
    expect(store.status().locked).toBe('config.json has a mistake on line 1, so your last good settings are in use. Fix it to save changes here.')
    await writeFile(file, '{ "glow": 7, "rain": false }')
    await settled()
    expect(seen.map(({ config }) => [config.glow, config.rain])).toEqual([[7, false]])
    expect(store.status().locked).toBeUndefined()
    expect(told).toHaveBeenCalledTimes(2)
  })

  it('tell about a wrong value, and no longer once it is right', async () => {
    const { store } = await start('{}')
    await writeFile(file, '{ "glow": "bright" }')
    await expect.poll(() => store.status().problems).toEqual(['glow is "bright". It takes a number from 0 to 100, so 60 is in use.'])
    await writeFile(file, '{ "glow": 5 }')
    await expect.poll(() => store.status().problems).toEqual([])
  })

  it('tell only about the mistake while the file is not valid JSON', async () => {
    const { store } = await start('{ "glow": "bright" }')
    expect(store.status().problems).toHaveLength(1)
    await writeFile(file, '{ "glow": "bright", }')
    await expect.poll(() => store.status()).toEqual({ locked: expect.stringContaining('mistake on line 1'), problems: [] })
    await writeFile(file, '{ "glow": "bright" }')
    await expect.poll(() => store.status()).toEqual({ locked: undefined, problems: [expect.stringContaining('glow is "bright"')] })
  })

  it('go back to the defaults when the file is deleted', async () => {
    const { store } = await start('{ "glow": 5 }')
    await rm(file)
    await expect.poll(() => store.get()).toEqual(DEFAULT_CONFIG)
    await store.ensure()
    expect(await json()).toEqual({ $schema: './config.schema.json' })
  })
})

describe('reset', () => {
  it('keeps the old file, also a broken one, and a second reset does not replace it', async () => {
    const { store, seen } = await start('{ "glow": 5 }')
    await writeFile(file, '{ "glow": 7, }')
    await store.reset()
    expect(store.get()).toEqual(DEFAULT_CONFIG)
    expect(store.status().locked).toBeUndefined()
    expect(seen).toHaveLength(1)
    await store.reset()
    expect(await readFile(path.join(dir, 'config.backup.json'), 'utf8')).toBe('{ "glow": 7, }')
  })
})
