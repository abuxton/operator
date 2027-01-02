import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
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

describe('clear', () => {
  const exists = (...parts: string[]) => readFile(path.join(dir, ...parts)).then(() => true, () => false)

  it('counts the sessions that have something, and the damaged files', async () => {
    await mkdir(path.join(dir, 'demo'))
    await writeFile(path.join(dir, 'demo', 'bad.json'), '{')
    const store = await openMetaStore(dir)
    await store.set('demo:a', { pinned: true })
    await store.set('demo:b', { title: 'x' })
    await store.set('demo:c', { pinned: false })
    await store.set('other:a', { notes: 'n' })
    expect(store.counts()).toEqual([{ agent: 'demo', sessions: 2, damaged: 1 }, { agent: 'other', sessions: 1, damaged: 0 }])
  })

  it('keeps when a session was archived, counts it, and forgets it again', async () => {
    const archivedAt = '2026-01-01T00:00:00.000Z'
    await (await openMetaStore(dir)).set('demo:a', { archivedAt })
    const store = await openMetaStore(dir)
    expect(store.all().get('demo:a')).toMatchObject({ archivedAt })
    expect(store.counts()).toEqual([{ agent: 'demo', sessions: 1, damaged: 0 }])
    await store.set('demo:a', { archivedAt: undefined })
    expect((await openMetaStore(dir)).counts()).toEqual([])
  })

  it('deletes one agent\'s files and leaves the others', async () => {
    const store = await openMetaStore(dir)
    await store.set('demo:a', { pinned: true })
    await store.set('other:a', { pinned: true })
    await store.clear('demo')
    expect([...store.all().keys()]).toEqual(['other:a'])
    expect([await exists('demo', 'a.json'), await exists('other', 'a.json')]).toEqual([false, true])
    await store.clear()
    expect(store.all().size).toBe(0)
    expect(store.counts()).toEqual([])
    expect((await openMetaStore(dir)).all().size).toBe(0)
  })

  it('deletes damaged files too, after which that session can be saved again', async () => {
    await mkdir(path.join(dir, 'demo'))
    await writeFile(path.join(dir, 'demo', 'a.json'), '{')
    const store = await openMetaStore(dir)
    await store.clear()
    expect(await exists('demo', 'a.json')).toBe(false)
    await expect(store.set('demo:a', { notes: 'n' })).resolves.toMatchObject({ notes: 'n' })
  })

  it('waits for a save that is under way, so its note does not come back', async () => {
    const store = await openMetaStore(dir)
    const saving = store.set('demo:a', { notes: 'n' })
    await store.clear()
    await saving
    expect(store.all().size).toBe(0)
    expect(await exists('demo', 'a.json')).toBe(false)
  })

  it('deletes nothing outside its folder, nor files it did not make', async () => {
    const outside = await mkdtemp(path.join(tmpdir(), 'operator-outside-'))
    await writeFile(path.join(outside, 'a.json'), '{"tags":[],"notes":"n","pinned":false}')
    await mkdir(path.join(dir, 'demo'))
    await symlink(path.join(outside, 'a.json'), path.join(dir, 'demo', 'a.json'))
    await symlink(outside, path.join(dir, 'linked'))
    await writeFile(path.join(dir, 'demo', 'mine.txt'), '')
    const store = await openMetaStore(dir)
    expect(store.all().size).toBe(2)
    await store.clear('..')
    expect(store.all().size).toBe(2)
    await store.clear()
    expect(store.all().size).toBe(0)
    expect(await readdir(outside)).toEqual(['a.json'])
    expect(await readdir(path.join(dir, 'demo'))).toEqual(['mine.txt'])
    await rm(outside, { recursive: true })
  })

  it('deletes the rest when some files cannot be, and says how many are left', async () => {
    const store = await openMetaStore(dir)
    await store.set('demo:a', { pinned: true })
    await store.set('other:a', { pinned: true })
    // A folder in the file's place can't be deleted as a file.
    await rm(path.join(dir, 'demo', 'a.json'))
    await mkdir(path.join(dir, 'demo', 'a.json'))
    await expect(store.clear()).rejects.toThrow('1 file')
    expect([...store.all().keys()]).toEqual(['demo:a'])
  })
})
