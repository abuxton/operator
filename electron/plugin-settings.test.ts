import { expect, it } from 'vitest'
import type { SettingField } from '../core/contract'
import { checkValues, valuesOf } from './plugin-settings'

const fields: SettingField[] = [
  { key: 'prefix', label: 'Prefix', type: 'text' },
  { key: 'quiet', label: 'Quiet', type: 'toggle', default: true },
  { key: 'dir', label: 'Folder', type: 'folder' },
]

it('fills in defaults, and ignores saved values that no longer fit', () => {
  expect(valuesOf(fields, {})).toEqual({ quiet: true })
  expect(valuesOf(fields, { quiet: 'yes', prefix: 'x', gone: 'y' })).toEqual({ quiet: true, prefix: 'x' })
})

it('finds a folder in the home folder', () => {
  expect(valuesOf(fields, { dir: '~/x', prefix: '~/x' }, '/me')).toEqual({ quiet: true, dir: '/me/x', prefix: '~/x' })
  expect(valuesOf(fields, { dir: '~other' }, '/me')).toEqual({ quiet: true, dir: '~other' })
})

it('refuses unknown settings, wrong types, and folders that were not chosen in the folder window', () => {
  expect(() => checkValues(fields, { prefix: 'x', quiet: false })).not.toThrow()
  expect(() => checkValues(fields, { dir: '' })).not.toThrow()
  expect(() => checkValues(fields, { nope: 'x' })).toThrow('nope')
  expect(() => checkValues(fields, { quiet: 'x' })).toThrow('quiet')
  expect(() => checkValues(fields, { dir: '/etc' })).toThrow('dir')
})
