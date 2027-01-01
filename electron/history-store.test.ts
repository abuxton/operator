import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { record } from '../core/contract/fixtures'
import { mergeSessions, type Session } from '../core/merge'
import { openHistoryStore } from './history-store'

let dir: string
beforeEach(async () => { dir = await mkdtemp(path.join(tmpdir(), 'operator-')) })
afterEach(async () => {
  vi.restoreAllMocks()
  await rm(dir, { recursive: true })
})

const session = (nativeId: string, over: Parameters<typeof record>[0] = {}): Session => mergeSessions(
  [{ agent: 'acme', platform: 'acme/cli', stale: false, methods: ['scan'], records: [record({ nativeId, ...over })] }], [], new Map())[0]
const daily = (outputTokens: number) => [{ date: '2026-01-01', inputTokens: 10, outputTokens }]
const kept = async (year = 2026) => JSON.parse(await readFile(path.join(dir, `${year}.json`), 'utf8'))
/** One that saves, and one that reads what was saved. */
const reopen = async (store: Awaited<ReturnType<typeof openHistoryStore>>) => {
  await store.close()
  return openHistoryStore(dir)
}

it('keeps the last numbers of a session that disappears', async () => {
  const store = await openHistoryStore(dir)
  store.record([session('a', { daily: daily(1) }), session('b')], Date.now())
  store.record([session('a', { daily: daily(5) })], Date.now())
  store.record([], Date.now())
  const again = await reopen(store)
  expect(again.sessions().map(({ key }) => key).sort()).toEqual(['acme:a', 'acme:b'])
  expect(again.sessions().find(({ key }) => key === 'acme:a')).toMatchObject({ agent: 'acme', platforms: ['acme/cli'], daily: daily(5) })
})

it('keeps a session once when it comes back, even if it now started in another year', async () => {
  const store = await openHistoryStore(dir)
  store.record([session('a')], Date.now())
  const again = await reopen(store)
  again.record([session('a', { createdAt: '2025-12-31T10:00:00.000Z', daily: daily(9) })], Date.now())
  const last = await reopen(again)
  expect(last.sessions()).toMatchObject([{ key: 'acme:a', daily: daily(9) }])
  expect((await kept(2026)).sessions).toEqual([])
  expect((await kept(2025)).sessions).toHaveLength(1)
})

it('keeps no words of the person or the agent', async () => {
  const store = await openHistoryStore(dir)
  store.record([session('a', {
    title: 'SECRET', lastPrompt: 'SECRET', branch: 'SECRET', repository: 'SECRET', cwd: '/home/dev/project',
    threads: [{ id: 'x', kind: 'skill', label: 'SECRET', running: false }], continueCommand: 'SECRET', daily: daily(1),
  })], Date.now())
  await store.close()
  const text = await readFile(path.join(dir, '2026.json'), 'utf8')
  expect(text).toContain('/home/dev/project')
  expect(text).not.toContain('SECRET')
})

it('keeps a damaged file under another name, and goes on in a new one', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  await writeFile(path.join(dir, '2026.json'), '{ "began": ')
  const store = await openHistoryStore(dir)
  expect(store.sessions()).toEqual([])
  store.record([session('a')], Date.now())
  await store.close()
  expect((await kept()).sessions).toHaveLength(1)
  const copy = (await readdir(dir)).find((name) => name !== '2026.json')!
  expect(await readFile(path.join(dir, copy), 'utf8')).toBe('{ "began": ')
})

it('goes on without the entries that are wrong, and keeps a copy of them', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const store = await openHistoryStore(dir)
  store.record([session('a')], Date.now())
  await store.close()
  const file = await kept()
  await writeFile(path.join(dir, '2026.json'), JSON.stringify({ ...file, sessions: [...file.sessions, { key: 'acme:b' }] }))
  const again = await openHistoryStore(dir)
  expect(again.sessions().map(({ key }) => key)).toEqual(['acme:a'])
  expect(await readdir(dir)).toHaveLength(2)
  // The file itself is mended, so the next start makes no second copy.
  await reopen(again)
  expect(await readdir(dir)).toHaveLength(2)
})

it('saves at most once a minute, and only when something changed', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  try {
    const store = await openHistoryStore(dir)
    store.record([session('a', { daily: daily(1) })], Date.now())
    await vi.advanceTimersByTimeAsync(59_000)
    expect(await readdir(dir)).toEqual([])
    vi.advanceTimersByTime(1000)
    await vi.waitFor(async () => expect((await kept()).sessions).toHaveLength(1))
    store.record([session('a', { daily: daily(1) })], Date.now())
    expect(vi.getTimerCount()).toBe(0)
    store.record([session('a', { daily: daily(2) })], Date.now())
    expect(vi.getTimerCount()).toBe(1)
    await store.close()
    expect((await kept()).sessions[0].daily).toEqual(daily(2))
  } finally {
    vi.useRealTimers()
  }
})

it('remembers when it began, and begins again once cleared', async () => {
  const store = await openHistoryStore(dir)
  const { began } = store
  store.record([session('a')], Date.now())
  const again = await reopen(store)
  expect(again.began).toBe(began)
  await new Promise((resolve) => setTimeout(resolve, 5))
  await again.clear()
  expect(again.began > began).toBe(true)
  expect(again.sessions()).toEqual([])
  const last = await reopen(again)
  expect(last.sessions()).toEqual([])
  expect(last.began).toBe(again.began)
})

it('takes nothing from a scan that began before it was cleared', async () => {
  const store = await openHistoryStore(dir)
  const began = Date.now() - 1000
  store.record([session('a')], began)
  await store.clear()
  store.record([session('a')], began)
  expect(store.sessions()).toEqual([])
  store.record([session('b')], Date.now() + 1)
  expect(store.sessions().map(({ key }) => key)).toEqual(['acme:b'])
})

it('clears what a save that was cut off left behind', async () => {
  const store = await openHistoryStore(dir)
  await writeFile(path.join(dir, '2026.json.0f8fad5b-d9cb-469f-a165-70867728950e.tmp'), '{}')
  await writeFile(path.join(dir, 'mine.txt'), '')
  await store.clear()
  expect((await readdir(dir)).sort()).toEqual([expect.stringMatching(/^\d{4}\.json$/), 'mine.txt'])
})
