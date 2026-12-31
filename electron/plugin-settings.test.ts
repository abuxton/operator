import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { SettingField } from '../core/contract'
import { checkValues, openPluginSettings, valuesOf } from './plugin-settings'

let dir: string
beforeEach(async () => { dir = await mkdtemp(path.join(tmpdir(), 'operator-')) })
afterEach(() => rm(dir, { recursive: true }))
const fields: SettingField[] = [
  { key: 'prefix', label: 'Prefix', type: 'text' },
  { key: 'quiet', label: 'Quiet', type: 'toggle', default: true },
  { key: 'dir', label: 'Folder', type: 'folder' },
]

it('remembers switches and values', async () => {
  const file = path.join(dir, 'plugins.json')
  const store = await openPluginSettings(file)
  await Promise.all([store.setEnabled('demo/cli', false), store.setValues('demo/cli', { prefix: 'x' })])
  await store.setValues('demo/cli', { quiet: false })
  expect((await openPluginSettings(file)).get()).toEqual({ disabled: ['demo/cli'], values: { 'demo/cli': { prefix: 'x', quiet: false } } })
  await store.setEnabled('demo/cli', true)
  expect(store.get().disabled).toEqual([])
})

it('fills in defaults, and ignores saved values that no longer fit', () => {
  expect(valuesOf(fields, {})).toEqual({ quiet: true })
  expect(valuesOf(fields, { quiet: 'yes', prefix: 'x', gone: 'y' })).toEqual({ quiet: true, prefix: 'x' })
})

it('refuses unknown settings, wrong types, and folders that were not chosen in the folder window', () => {
  expect(() => checkValues(fields, { prefix: 'x', quiet: false })).not.toThrow()
  expect(() => checkValues(fields, { dir: '' })).not.toThrow()
  expect(() => checkValues(fields, { nope: 'x' })).toThrow('nope')
  expect(() => checkValues(fields, { quiet: 'x' })).toThrow('quiet')
  expect(() => checkValues(fields, { dir: '/etc' })).toThrow('dir')
})
