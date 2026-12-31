import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PlatformError } from '../core/contract'
import { record } from '../core/contract/fixtures'
import type { PluginState } from '../core/plugins'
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
  const store = createSessionStore({ host, meta: () => new Map(), isVisible: () => visible })
  const changed = vi.fn()
  store.onChange(changed)
  return {
    store, host, calls, changed, platforms,
    set: (id: string, state: PluginState) => { states[id] = state; hostChanged() },
    show: (value: boolean) => { visible = value },
    keys: () => store.list().map(({ key }) => key),
  }
}
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('scanning', () => {
  it('scans every 10 seconds while visible, and stops while hidden', async () => {
    const { store, calls, show } = setUp({ 'acme/cli': { scan: () => [record()] } })
    store.start()
    await wait(0)
    expect(calls).toHaveLength(1)
    await wait(20_000)
    expect(calls).toHaveLength(3)
    show(false)
    await wait(60_000)
    expect(calls).toHaveLength(3)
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

  it('looks again for an agent that was not there', async () => {
    const { store, calls, set } = setUp({ 'acme/cli': { scan: () => [record()] } })
    set('acme/cli', 'unavailable')
    await store.refresh()
    expect(calls).toEqual(['recheck acme/cli'])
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
