import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../core/settings'
import { migrateSettings } from './migrate-settings'

let userData: string
let config: string
let state: string
beforeEach(async () => {
  userData = await mkdtemp(path.join(tmpdir(), 'operator-'))
  config = path.join(userData, 'dots', 'config.json')
  state = path.join(userData, 'state.json')
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(async () => {
  vi.restoreAllMocks()
  await rm(userData, { recursive: true })
})

const walls = [{ id: '1', x: 0, y: 0, width: 10, height: 10 }]
const old = async () => {
  await writeFile(path.join(userData, 'settings.json'), JSON.stringify({ ...DEFAULT_SETTINGS, accent: '#ffb000', rainSpeed: 140, agentOrder: ['a'], walls }))
  await writeFile(path.join(userData, 'plugins.json'), JSON.stringify({ disabled: ['a/desktop'], values: { 'a/cli': { dataDir: '/x' } } }))
}
const moved = {
  $schema: './config.schema.json', accent: '#ffb000', rainSpeed: 140,
  plugins: { off: ['a/desktop'], settings: { 'a/cli': { dataDir: '/x' } } },
}
const json = async (file: string) => JSON.parse(await readFile(file, 'utf8'))
const run = () => migrateSettings({ userData, config, state })

it('moves what was changed, what was remembered and the plugins, and renames the old files', async () => {
  await old()
  expect(await run()).toBeUndefined()
  expect(await json(config)).toEqual(moved)
  expect(await json(state)).toEqual({ agentOrder: ['a'], walls })
  expect((await readdir(userData)).sort()).toEqual(['dots', 'plugins.old.json', 'settings.old.json', 'state.json'])
  // Deleting the new file later doesn't bring the old settings back.
  await rm(config)
  expect(await run()).toBeUndefined()
  await expect(json(config)).rejects.toThrow()
})

it('does nothing without old files', async () => {
  expect(await run()).toBeUndefined()
  expect(await readdir(userData)).toEqual([])
})

it('keeps the old files and returns their settings when the new one cannot be written, and moves them next time', async () => {
  await old()
  await writeFile(path.join(userData, 'dots'), 'in the way')
  expect(await run()).toEqual(moved)
  expect(await readdir(userData)).toEqual(expect.arrayContaining(['settings.json', 'plugins.json']))
  await rm(path.join(userData, 'dots'))
  expect(await run()).toBeUndefined()
  expect(await json(config)).toEqual(moved)
})

it('leaves a config.json that is already there, such as one from another computer', async () => {
  await old()
  await mkdir(path.dirname(config))
  await writeFile(config, '{ "glow": 5 }')
  await run()
  expect(await json(config)).toEqual({ glow: 5 })
  expect(await json(state)).toEqual({ agentOrder: ['a'], walls })
  expect(await readdir(userData)).toContain('settings.old.json')
})
