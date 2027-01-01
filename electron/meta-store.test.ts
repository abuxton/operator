import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { openMetaStore } from './meta-store'

let dir: string
beforeEach(async () => { dir = await mkdtemp(path.join(tmpdir(), 'operator-')) })
afterEach(() => rm(dir, { recursive: true }))

it('remembers what was saved, one file per session', async () => {
  const store = await openMetaStore(dir)
  await store.set('demo:a', { pinned: true })
  await store.set('demo:a', { tags: ['x'] })
  const expected = { tags: ['x'], notes: '', pinned: true }
  expect(store.all().get('demo:a')).toEqual(expected)
  expect((await openMetaStore(dir)).all()).toEqual(new Map([['demo:a', expected]]))
  expect(JSON.parse(await readFile(path.join(dir, 'demo', 'a.json'), 'utf8'))).toEqual(expected)
})

it('keeps both of two overlapping changes', async () => {
  const store = await openMetaStore(dir)
  await Promise.all([store.set('demo:a', { pinned: true }), store.set('demo:a', { notes: 'n' })])
  expect((await openMetaStore(dir)).all().get('demo:a')).toEqual({ tags: [], notes: 'n', pinned: true })
})

it('reads a corrupt file as empty and never overwrites it', async () => {
  await mkdir(path.join(dir, 'demo'))
  const file = path.join(dir, 'demo', 'a.json')
  await writeFile(file, '{ "tags": [')
  const store = await openMetaStore(dir)
  expect(store.all().size).toBe(0)
  await expect(store.set('demo:a', { pinned: true })).rejects.toThrow(`this session's notes file is damaged: ${file}`)
  expect(await readFile(file, 'utf8')).toBe('{ "tags": [')
})

it('says when everything asked for has been saved', async () => {
  const store = await openMetaStore(dir)
  void store.set('demo:a', { notes: 'n' })
  await store.settled()
  expect(JSON.parse(await readFile(path.join(dir, 'demo', 'a.json'), 'utf8'))).toMatchObject({ notes: 'n' })
})

it('refuses keys that would leave its folder', async () => {
  const store = await openMetaStore(dir)
  await expect(store.set('demo:../../x', { pinned: true })).rejects.toThrow()
})
