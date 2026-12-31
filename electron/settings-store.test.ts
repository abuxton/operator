import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { DEFAULT_CONFIG } from '../core/config'
import { DEFAULT_SETTINGS } from '../core/settings'
import { openSettings } from './settings-store'

let dir: string
let file: string
const config = { get: () => ({ ...DEFAULT_CONFIG, glow: 5 }), set: () => Promise.resolve() }
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'operator-'))
  file = path.join(dir, 'state.json')
})
afterEach(() => rm(dir, { recursive: true }))

it('puts what was chosen and what is remembered together, and keeps them in their own files', async () => {
  const store = await openSettings(config, file)
  expect(store.get()).toEqual({ ...DEFAULT_SETTINGS, glow: 5 })
  await store.remember({ agentOrder: ['a'] })
  expect((await openSettings(config, file)).get()).toEqual({ ...DEFAULT_SETTINGS, glow: 5, agentOrder: ['a'] })
  expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ agentOrder: ['a'], walls: [] })
})

it('starts from a broken file, and keeps a copy of it', async () => {
  await writeFile(file, '{ "agentOrder": ["a"], }')
  expect((await openSettings(config, file)).get().agentOrder).toEqual([])
  expect(await readFile(path.join(dir, 'state.invalid.json'), 'utf8')).toBe('{ "agentOrder": ["a"], }')
})
