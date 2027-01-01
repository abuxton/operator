import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { openSkillStore } from './skill-store'

let dir: string
let file: string
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-skill-store-'))
  file = path.join(dir, 'skills.json')
})
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

it('remembers what was reviewed, and says when it has changed since', async () => {
  const store = await openSkillStore(file)
  expect(store.stateOf({ folderId: 'a', hash: '1' })).toBe('never')
  await store.markReviewed({ folderId: 'a', hash: '1' })
  const again = await openSkillStore(file)
  expect(again.stateOf({ folderId: 'a', hash: '1' })).toBe('reviewed')
  expect(again.stateOf({ folderId: 'a', hash: '2' })).toBe('changed')
  // The same files somewhere else, such as once they are installed.
  expect(again.stateOf({ folderId: 'c', hash: '1' })).toBe('reviewed')
  expect(again.stateOf({ folderId: 'a', hash: '' })).toBe('changed')
  expect(again.stateOf({ folderId: 'constructor', hash: '' })).toBe('never')
})

it('refuses a skill that couldn\'t be read whole', async () => {
  const store = await openSkillStore(file)
  await expect(store.markReviewed({ folderId: 'a', hash: '' })).rejects.toThrow('too large')
  expect(store.stateOf({ folderId: 'a', hash: '' })).toBe('never')
})

it('remembers the folders that were added, each once', async () => {
  const store = await openSkillStore(file)
  await Promise.all([store.addFolder(dir), store.addFolder(path.join(dir, 'b')), store.addFolder(dir)])
  await store.removeFolder(path.join(dir, 'b'))
  expect((await openSkillStore(file)).folders()).toEqual([dir])
})

it('keeps what is right in a file with slips', async () => {
  fs.writeFileSync(file, JSON.stringify({ reviewed: { a: { hash: '1', reviewedAt: '2027-01-01T10:00:00.000Z' }, b: 'nonsense' }, folders: [dir, 'relative', 4] }))
  const store = await openSkillStore(file)
  expect([store.stateOf({ folderId: 'a', hash: '1' }), store.stateOf({ folderId: 'b', hash: '2' }), store.folders()]).toEqual(['reviewed', 'never', [dir]])
})
