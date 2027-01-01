import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CHECK_EVERY_MS, createUpdates } from './updates'

const release = (version = 'v0.2.0', url = `https://github.com/abuxton/operator/releases/tag/${version}`) =>
  Response.json({ tag_name: version, html_url: url })

function setUp(answer: () => Response | Promise<Response>, enabled = true) {
  const settings = { enabled }
  const fetch = vi.fn(async () => answer())
  const changed = vi.fn()
  const updates = createUpdates({ version: '0.1.0', fetch, enabled: () => settings.enabled, onChange: changed })
  return { updates, fetch, changed, settings }
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

it('finds a newer release', async () => {
  const { updates, changed } = setUp(() => release())
  await updates.check()
  expect(updates.status()).toEqual({ state: 'newer', latest: { version: '0.2.0', url: 'https://github.com/abuxton/operator/releases/tag/v0.2.0' } })
  expect(changed).toHaveBeenCalled()
})

it('says when this is the newest', async () => {
  const { updates } = setUp(() => release('v0.1.0'))
  await updates.check()
  expect(updates.status()).toEqual({ state: 'newest' })
})

it('takes a repository without releases as nothing newer', async () => {
  const { updates } = setUp(() => new Response('{}', { status: 404 }))
  await updates.check()
  expect(updates.status()).toEqual({ state: 'newest' })
})

it.each<[string, () => Response | Promise<Response>]>([
  ['offline', () => Promise.reject(new TypeError('fetch failed'))],
  ['rate limited', () => new Response('{}', { status: 403 })],
  ['not JSON', () => new Response('<html>')],
  ['no version', () => Response.json({ html_url: 'https://github.com/abuxton/operator/releases/tag/x' })],
  ['another repository', () => release('v0.2.0', 'https://github.com/someone/operator/releases/tag/v0.2.0')],
  ['a path that climbs out', () => release('v0.2.0', 'https://github.com/abuxton/operator/releases/../../../someone/else')],
  ['another host', () => release('v0.2.0', 'https://github.com.example.com/abuxton/operator/releases/tag/v0.2.0')],
  ['too large', () => new Response(`{"tag_name":"v0.2.0","filler":"${'x'.repeat(1_100_000)}"}`)],
])('has no news when the answer is no use: %s', async (_name, answer) => {
  const { updates } = setUp(answer)
  await updates.check()
  expect(updates.status()).toEqual({ state: 'failed' })
})

it('keeps a release it found when a later check fails', async () => {
  let online = true
  const { updates } = setUp(() => (online ? release() : Promise.reject(new TypeError('fetch failed'))))
  await updates.check()
  online = false
  await updates.check()
  expect(updates.status()).toMatchObject({ state: 'newer', latest: { version: '0.2.0' } })
})

it('asks once for checks at the same time', async () => {
  const { updates, fetch } = setUp(() => release())
  await Promise.all([updates.check(), updates.check()])
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('checks at the start and then once a day', async () => {
  const { updates, fetch } = setUp(() => release())
  updates.start()
  await vi.advanceTimersByTimeAsync(0)
  expect(fetch).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(CHECK_EVERY_MS - 3_600_001)
  expect(fetch).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(3_600_001)
  expect(fetch).toHaveBeenCalledTimes(2)
  updates.stop()
  await vi.advanceTimersByTimeAsync(CHECK_EVERY_MS * 2)
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('never asks by itself while the setting is off, and forgets what it found', async () => {
  const { updates, fetch, settings } = setUp(() => release(), false)
  updates.start()
  await vi.advanceTimersByTimeAsync(CHECK_EVERY_MS * 2)
  expect(fetch).not.toHaveBeenCalled()

  settings.enabled = true
  updates.settingChanged()
  await vi.advanceTimersByTimeAsync(0)
  expect(updates.status().state).toBe('newer')

  settings.enabled = false
  updates.settingChanged()
  expect(updates.status()).toEqual({ state: 'unknown' })
  updates.stop()
})
