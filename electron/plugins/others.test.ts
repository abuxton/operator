import { chmodSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { manifest } from '../../core/contract/fixtures'
import type { SupportEntry } from '../../core/support'
import { otherAgents } from './others'

let home: string
beforeEach(() => { home = mkdtempSync(path.join(tmpdir(), 'operator-others-')) })
afterEach(() => { rmSync(home, { recursive: true, force: true }) })

const entry = (id: string, ...looksFor: string[]): SupportEntry =>
  ({ id, name: id, status: 'not-yet', why: 'Nobody has looked.', ...(looksFor.length ? { looksFor } : {}) })

it('puts those on this computer first, even with a folder that cannot be read', async () => {
  mkdirSync(path.join(home, '.gamma'))
  chmodSync(path.join(home, '.gamma'), 0)
  const list = await otherAgents([entry('beta', '~/.beta'), entry('gamma', '~/.none', '~/.gamma'), entry('delta')], [], home)
  expect(list.map(({ id, found }) => [id, found])).toEqual([['gamma', true], ['beta', false], ['delta', false]])
})

it('leaves out what has a plugin', async () => {
  expect((await otherAgents([entry('acme/cli'), entry('acme/desktop')], [manifest()], home)).map(({ id }) => id)).toEqual(['acme/desktop'])
})
