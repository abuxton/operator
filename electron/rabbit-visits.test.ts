import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Session } from '../core/merge'
import { createRabbitVisits, EVERY_MS, FIRST_MS, LOOK_MS, STAYS_MS } from './rabbit-visits'

const MINUTE = 60_000
const done = (key: string): Session => ({ key, status: 'running', turn: 'ready', stale: false, updatedAt: new Date(Date.now() - 20 * MINUTE).toISOString() } as Session)

function setUp(keys = ['a', 'b']) {
  const world = { sessions: keys.map(done), surprises: true, away: false, shown: true }
  const onChange = vi.fn()
  const visits = createRabbitVisits({
    sessions: () => world.sessions, enabled: () => world.surprises, isAway: () => world.away, isShown: () => world.shown, onChange,
  })
  return { world, visits, onChange }
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

it('comes some time after the start, stays for a moment and comes back to another session', () => {
  const { visits, onChange } = setUp()
  visits.start()
  vi.advanceTimersByTime(FIRST_MS - LOOK_MS)
  expect(visits.now()).toBeNull()
  vi.advanceTimersByTime(LOOK_MS)
  const first = visits.now()!.key
  expect(onChange).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(STAYS_MS)
  expect(visits.now()).toBeNull()
  expect(onChange).toHaveBeenCalledTimes(2)
  vi.advanceTimersByTime(EVERY_MS - STAYS_MS - LOOK_MS)
  expect(visits.now()).toBeNull()
  vi.advanceTimersByTime(LOOK_MS)
  expect(visits.now()!.key).not.toBe(first)
  visits.stop()
})

it('waits for someone to be there, a rain that shows the session, and the setting', () => {
  const { visits, world } = setUp(['a'])
  visits.start()
  world.away = true
  vi.advanceTimersByTime(FIRST_MS + 2 * LOOK_MS)
  expect(visits.now()).toBeNull()
  world.away = false
  world.shown = false
  vi.advanceTimersByTime(2 * LOOK_MS)
  expect(visits.now()).toBeNull()
  world.shown = true
  world.surprises = false
  vi.advanceTimersByTime(2 * LOOK_MS)
  expect(visits.now()).toBeNull()
  world.surprises = true
  vi.advanceTimersByTime(LOOK_MS)
  expect(visits.now()?.key).toBe('a')
  visits.stop()
})

it('leaves at once when it was followed, switched off, or the session gets a rabbit of its own', () => {
  for (const end of [
    ({ visits }: ReturnType<typeof setUp>) => visits.opened('a'),
    ({ visits, world }: ReturnType<typeof setUp>) => { world.surprises = false; visits.changed() },
    ({ visits, world }: ReturnType<typeof setUp>) => { world.sessions = [{ ...world.sessions[0], turn: 'waiting' }]; visits.changed() },
    ({ visits, world }: ReturnType<typeof setUp>) => { world.sessions = []; visits.changed() },
  ]) {
    const made = setUp(['a'])
    made.visits.start()
    vi.advanceTimersByTime(FIRST_MS)
    expect(made.visits.now()?.key).toBe('a')
    end(made)
    expect(made.visits.now()).toBeNull()
    made.visits.stop()
  }
})

it('does not go to a session that was just opened', () => {
  const { visits } = setUp(['a'])
  visits.start()
  visits.opened('a')
  vi.advanceTimersByTime(FIRST_MS + 2 * LOOK_MS)
  expect(visits.now()).toBeNull()
  visits.stop()
})
