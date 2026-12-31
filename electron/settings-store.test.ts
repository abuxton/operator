import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../core/settings'
import { openSettings } from './settings-store'

let dir: string
let file: string
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'operator-'))
  file = path.join(dir, 'settings.json')
})
afterEach(() => rm(dir, { recursive: true }))

describe('openSettings', () => {
  it('starts with defaults and remembers changes', async () => {
    const store = await openSettings(file)
    expect(store.get()).toEqual(DEFAULT_SETTINGS)
    expect(await store.set({ density: 'compact' })).toEqual({ ...DEFAULT_SETTINGS, scale: 1, density: 'compact' })
    expect((await openSettings(file)).get().density).toBe('compact')
  })

  it('keeps both of two overlapping changes', async () => {
    const store = await openSettings(file)
    await Promise.all([store.set({ density: 'compact' }), store.set({ scale: 1.2 })])
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ ...DEFAULT_SETTINGS, scale: 1.2, density: 'compact' })
  })

  it('starts from a file with a trailing comma, and keeps a copy of it', async () => {
    const edited = '{ "density": "compact", }'
    await writeFile(file, edited)
    expect((await openSettings(file)).get()).toEqual(DEFAULT_SETTINGS)
    expect(await readFile(path.join(dir, 'settings.invalid.json'), 'utf8')).toBe(edited)
  })

  it('reports a failed save, stays unchanged, and still saves later', async () => {
    const store = await openSettings(file)
    await mkdir(path.join(file, 'in-the-way'), { recursive: true })
    await expect(store.set({ density: 'compact' })).rejects.toThrow()
    expect(store.get()).toEqual(DEFAULT_SETTINGS)
    await rm(file, { recursive: true })
    await expect(store.set({ scale: 1.1 })).resolves.toEqual({ ...DEFAULT_SETTINGS, scale: 1.1, density: 'default' })
  })
})
