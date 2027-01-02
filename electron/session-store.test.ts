import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PlatformError } from '../core/contract'
import { record } from '../core/contract/fixtures'
import type { PluginState } from '../core/plugins'
import { EMPTY_META, type SessionMeta } from '../core/merge'
import { createSessionStore, type SessionHost } from './session-store'

type Handler = (...args: unknown[]) => unknown

/** Platforms as the host manager reports them, with answers a test can change. */
function setUp(platforms: Record<string, Record<string, Handler>>) {
  const states: Record<string, PluginState> = Object.fromEntries(Object.keys(platforms).map((id) => [id, 'ready']))
  const calls: string[] = []
  let hostChanged = () => undefined as void
  const host: SessionHost = {
    status: () => Object.entries(platforms).map(([id, methods]) =>
      ({ id, kind: 'platform', agent: id.split('/')[0], packageId: id.split('/')[0], state: states[id], methods: Object.keys(methods) })),
    call: (async (id: string, method: string, args: unknown[]) => {
      calls.push(`${method} ${id}`)
      return platforms[id][method](...args)
    }) as SessionHost['call'],
    recheck: async (id) => { calls.push(`recheck ${id}`) },
    log: vi.fn(),
    onChange: (listener) => { hostChanged = listener },
  }
  let visible = true
  let watched = false
  const saved = new Map<string, SessionMeta>()
  const meta = {
    all: () => saved,
    set: vi.fn(async (key: string, patch: Partial<SessionMeta>) => {
      const next = { ...EMPTY_META, ...saved.get(key), ...patch }
      saved.set(key, next)
      return next
    }),
  }
  let folderTags: string[] = []
  const store = createSessionStore({ host, meta, folderTags: () => folderTags, isVisible: () => visible, isWatched: () => watched })
  const changed = vi.fn()
  store.onChange(changed)
  return {
    store, host, meta, calls, changed, platforms,
    set: (id: string, state: PluginState) => { states[id] = state; hostChanged() },
    tagFolders: (tags: string[]) => { folderTags = tags },
    show: (value: boolean) => { visible = value },
    watch: (value: boolean) => { watched = value },
    keys: () => store.list().map(({ key }) => key),
  }
}
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('scanning', () => {
  it('scans every 10 seconds while visible, and stops while hidden', async () => {
    const { store, calls, show } = setUp({ 'acme/cli': { scan: () => [record()] } })
    const scans = () => calls.filter((call) => call === 'scan acme/cli')
    store.start()
    await wait(0)
    expect(scans()).toHaveLength(1)
    await wait(20_000)
    expect(scans()).toHaveLength(3)
    show(false)
    await wait(60_000)
    expect(scans()).toHaveLength(3)
    store.stop()
  })

  it('scans every 30 seconds while only the menu bar shows', async () => {
    const { store, calls, show, watch } = setUp({ 'acme/cli': { scan: () => [record()] } })
    show(false)
    watch(true)
    store.start()
    await wait(0)
    await wait(60_000)
    expect(calls.filter((call) => call === 'scan acme/cli')).toHaveLength(3)
    watch(false)
    await wait(60_000)
    expect(calls.filter((call) => call === 'scan acme/cli')).toHaveLength(3)
    store.stop()
  })

  it('starts no second scan of a slow platform, and shows the others meanwhile', async () => {
    let finish: (value: unknown) => void = () => undefined
    const { store, calls, keys } = setUp({
      'acme/cli': { scan: () => new Promise((resolve) => { finish = resolve }) },
      'beta/cli': { scan: () => [record()] },
    })
    store.start()
    await wait(25_000)
    expect(calls.filter((call) => call === 'scan acme/cli')).toHaveLength(1)
    expect(calls.filter((call) => call === 'scan beta/cli')).toHaveLength(3)
    expect(keys()).toEqual(['beta:s1'])
    finish([record()])
    await wait(0)
    expect(keys().sort()).toEqual(['acme:s1', 'beta:s1'])
    store.stop()
  })

  it('says so only when something changed', async () => {
    const { store, changed, platforms } = setUp({ 'acme/cli': { scan: () => [record()] } })
    await store.refresh()
    expect(changed).toHaveBeenCalledTimes(1)
    await store.refresh()
    expect(changed).toHaveBeenCalledTimes(1)
    platforms['acme/cli'].scan = () => [record({ status: 'running' })]
    await store.refresh()
    expect(changed).toHaveBeenCalledTimes(2)
  })

  it('drops unreadable sessions, counts them, and logs each problem once', async () => {
    const { store, host } = setUp({ 'acme/cli': { scan: () => [record(), { nativeId: 'bad' }] } })
    await store.refresh()
    await store.refresh()
    expect(store.info('acme/cli')).toMatchObject({ sessions: 1, unreadable: 1, lastScanAt: expect.any(String) })
    expect(host.log).toHaveBeenCalledTimes(1)
  })

  it('asks a platform that only annotates about the sessions its agent has', async () => {
    const annotate = vi.fn(() => ({ s1: { badges: ['CHAT'] } }))
    const { store } = setUp({ 'acme/cli': { scan: () => [record()] }, 'acme/desktop': { annotate }, 'beta/cli': { scan: () => [record({ nativeId: 'other' })] } })
    await store.refresh()
    expect(annotate).toHaveBeenCalledWith(['s1'])
    expect(store.list().find(({ key }) => key === 'acme:s1')).toMatchObject({ badges: ['CHAT'], platforms: ['acme/cli', 'acme/desktop'] })
  })

  it('asks again about sessions that were found while it was answering', async () => {
    const finish: Record<string, () => void> = {}
    const later = (name: string, answer: unknown) => new Promise((resolve) => { finish[name] = () => resolve(answer) })
    const asked: string[][] = []
    const { store, set } = setUp({
      'acme/cli': { scan: () => later('scan', [record()]) },
      'acme/desktop': {
        annotate: (ids) => {
          asked.push(ids as string[])
          return later('annotate', Object.fromEntries((ids as string[]).map((id) => [id, { title: 'From the desktop' }])))
        },
      },
    })
    set('acme/desktop', 'unavailable')
    void store.refresh()
    set('acme/desktop', 'ready')
    await wait(0)
    expect(asked).toEqual([[]])
    finish.scan()
    await wait(0)
    finish.annotate()
    await wait(0)
    expect(asked).toEqual([[], ['s1']])
    finish.annotate()
    await wait(0)
    expect(store.list()[0].platforms).toEqual(['acme/cli', 'acme/desktop'])
  })

  it('does not ask a platform that was switched off while it was answering', async () => {
    const finish: (() => void)[] = []
    const { store, set, calls } = setUp({
      'acme/cli': { scan: () => [record()] },
      'acme/desktop': { annotate: () => new Promise((resolve) => { finish.push(() => resolve({})) }) },
    })
    void store.refresh()
    await wait(0)
    void store.refresh()
    await wait(0)
    set('acme/desktop', 'disabled')
    finish[0]()
    await wait(0)
    expect(calls.filter((call) => call === 'annotate acme/desktop')).toHaveLength(1)
  })

  it('looks again for an agent that was not there', async () => {
    const { store, calls, set } = setUp({ 'acme/cli': { scan: () => [record()] } })
    set('acme/cli', 'unavailable')
    await store.refresh()
    expect(calls).toEqual(['recheck acme/cli'])
  })
})

describe('a platform that works', () => {
  it('is asked after each scan whether something is wrong now', async () => {
    const { store, calls } = setUp({ 'acme/cli': { scan: () => [record()] } })
    await store.refresh()
    expect(calls).toEqual(['scan acme/cli', 'recheck acme/cli'])
  })
})

describe('a platform that goes down', () => {
  it('keeps its sessions, marked stale, and scans at once when it is back', async () => {
    const { store, set, platforms, keys } = setUp({ 'acme/cli': { scan: () => [record(), record({ nativeId: 's2' })] } })
    await store.refresh()
    set('acme/cli', 'stale')
    expect(store.list().map(({ stale }) => stale)).toEqual([true, true])
    platforms['acme/cli'].scan = () => [record()]
    set('acme/cli', 'ready')
    await wait(0)
    expect(keys()).toEqual(['acme:s1'])
    expect(store.list()[0].stale).toBe(false)
  })

  it('is stale after a scan that failed, with the reason', async () => {
    const { store, platforms } = setUp({ 'acme/cli': { scan: () => [record()] } })
    await store.refresh()
    platforms['acme/cli'].scan = () => { throw new Error('bad disk') }
    await store.refresh()
    expect(store.list()[0].stale).toBe(true)
    expect(store.info('acme/cli')).toMatchObject({ error: 'bad disk', sessions: 1 })
  })

  it('takes its sessions with it when switched off, even from a scan still running', async () => {
    let finish: (value: unknown) => void = () => undefined
    const { store, set, platforms, keys } = setUp({ 'acme/cli': { scan: () => [record()] } })
    await store.refresh()
    platforms['acme/cli'].scan = () => new Promise((resolve) => { finish = resolve })
    void store.refresh()
    set('acme/cli', 'disabled')
    expect(keys()).toEqual([])
    finish([record()])
    await wait(0)
    expect(keys()).toEqual([])
  })
})

describe('detail', () => {
  it('asks a platform that can answer', async () => {
    const detail = vi.fn(() => ({ filesModified: ['a'] }))
    const { store } = setUp({ 'acme/cli': { scan: () => [record()], detail }, 'acme/desktop': { annotate: () => ({ s1: {} }) } })
    await store.refresh()
    expect(await store.detail('acme:s1')).toEqual({ filesModified: ['a'] })
    expect(detail).toHaveBeenCalledWith('s1')
    expect(await store.detail('acme:nope')).toBeNull()
    expect(await store.detail('junk')).toBeNull()
  })
})

it('works the list out again when asked, and says so only if it changed', async () => {
  const { store, changed, tagFolders } = setUp({ 'acme/cli': { scan: () => [record()] } })
  await store.refresh()
  changed.mockClear()
  store.reread()
  expect(changed).not.toHaveBeenCalled()
  tagFolders(['client'])
  store.reread()
  expect(changed).toHaveBeenCalledTimes(1)
  expect(store.list()[0].folderTags).toEqual(['client'])
})

describe('setMeta', () => {
  it('saves the tidied change, shows it at once, and says so', async () => {
    const { store, changed } = setUp({ 'acme/cli': { scan: () => [record()] } })
    await store.refresh()
    changed.mockClear()
    expect(await store.setMeta('acme:s1', { tags: [' a ', 'A', ''], title: ' Mine ' })).toEqual({ ok: true })
    expect(changed).toHaveBeenCalledTimes(1)
    expect(store.list()[0]).toMatchObject({ displayTitle: 'Mine', meta: { tags: ['a'] } })
  })

  it('refuses a session that is not there, and saves nothing', async () => {
    const { store, meta } = setUp({ 'acme/cli': { scan: () => [record()] } })
    await store.refresh()
    expect(await store.setMeta('acme:nope', { pinned: true })).toEqual({ ok: false, error: "Couldn't save: this session is no longer there." })
    expect(meta.set).not.toHaveBeenCalled()
  })

  it('gives the reason when it cannot save', async () => {
    const { store, meta } = setUp({ 'acme/cli': { scan: () => [record()] } })
    await store.refresh()
    meta.set.mockRejectedValueOnce(new Error('disk full'))
    expect(await store.setMeta('acme:s1', { pinned: true })).toEqual({ ok: false, error: "Couldn't save: disk full" })
    expect(await store.setMeta('acme:s1', { tags: ['x'.repeat(51)] })).toMatchObject({ ok: false, error: expect.stringContaining('50') })
  })
})

describe('archiving', () => {
  const scanned = async (over: Parameters<typeof record>[0]) => {
    const all = setUp({ 'acme/cli': { scan: () => [record(over)] } })
    await all.store.refresh()
    all.changed.mockClear()
    return all
  }

  it('archives a session and brings it back, and asks its agent for nothing', async () => {
    const { store, changed, calls } = await scanned({ status: 'ended' })
    const before = [...calls]
    await store.setMeta('acme:s1', { notes: 'kept' })
    expect(await store.setArchived('acme:s1', true)).toEqual({ ok: true })
    expect(store.list()[0]).toMatchObject({ archived: true, meta: { notes: 'kept' } })
    expect(await store.setArchived('acme:s1', false)).toEqual({ ok: true })
    expect(store.list()[0]).toMatchObject({ archived: false, meta: { notes: 'kept' } })
    expect(changed).toHaveBeenCalledTimes(3)
    expect(calls).toEqual(before)
  })

  it('archives one whose last activity is ahead of this clock', async () => {
    const { store } = await scanned({ status: 'ended', updatedAt: '2999-01-01T00:00:00.000Z' })
    await store.setArchived('acme:s1', true)
    expect(store.list()[0].archived).toBe(true)
  })

  it('refuses a running session, and one that is not there', async () => {
    const { store, meta } = await scanned({ status: 'running' })
    expect(await store.setArchived('acme:s1', true)).toEqual({ ok: false, error: 'This session is still running. Close it in its agent first.' })
    expect(await store.setArchived('acme:nope', true)).toEqual({ ok: false, error: 'This session is no longer there.' })
    expect(meta.set).not.toHaveBeenCalled()
  })

  it('gives the reason when it cannot save', async () => {
    const { store, meta } = await scanned({ status: 'ended' })
    meta.set.mockRejectedValueOnce(new Error('disk full'))
    expect(await store.setArchived('acme:s1', true)).toEqual({ ok: false, error: "Couldn't save: disk full" })
    expect(store.list()[0].archived).toBe(false)
  })
})

it('asks every platform of a session which folders may be shown', async () => {
  const { store } = setUp({
    'acme/cli': { scan: () => [record()], revealRoots: () => ['/a'] },
    'acme/desktop': { annotate: () => ({ s1: {} }), revealRoots: () => ['/b'] },
    'beta/cli': { scan: () => [record()], revealRoots: () => ['/c'] },
  })
  await store.refresh()
  expect((await store.revealRoots('acme:s1')).sort()).toEqual(['/a', '/b'])
  expect(await store.revealRoots('acme:nope')).toEqual([])
})

it('keeps the sessions of a platform that turns unreadable, marked stale, and says so', async () => {
  const { store, platforms } = setUp({ 'acme/cli': { scan: () => [record()] } })
  await store.refresh()
  platforms['acme/cli'].scan = () => { throw new PlatformError('unreadable', 'A new format') }
  await store.refresh()
  expect(store.list()).toMatchObject([{ key: 'acme:s1', stale: true }])
  expect(store.info('acme/cli')).toMatchObject({ error: 'A new format', problem: 'unreadable' })
  platforms['acme/cli'].scan = () => [record()]
  await store.refresh()
  expect(store.info('acme/cli').problem).toBeUndefined()
})
