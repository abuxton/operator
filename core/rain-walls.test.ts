import { describe, expect, it } from 'vitest'
import { shareSessions, type WallScreen } from './rain-walls'
import type { StreamGroup } from './workload'

type Shares = Map<string, string>
const NONE: Shares = new Map()
const some = (count: number, running: number) => Array.from({ length: count }, (_, i) =>
  ({ key: `s${i}`, status: i < running ? 'running' : 'idle' }) as StreamGroup)
const screen = (id: string, width = 1000): WallScreen => ({ id, area: { width, height: 1000 } })
const on = (shares: Shares, id: string) => [...shares].filter(([, screen]) => screen === id).map(([key]) => key)
const running = (keys: string[], most: number) => keys.filter((key) => Number(key.slice(1)) < most).length
const moved = (before: Shares, after: Shares) => [...after].filter(([key, id]) => before.has(key) && before.get(key) !== id).map(([key]) => key)

describe('sharing sessions between screens', () => {
  it('spreads the running ones and the rest evenly', () => {
    const shares = shareSessions(some(12, 4), [screen('main'), screen('w')], NONE)
    for (const id of ['main', 'w']) {
      expect(on(shares, id)).toHaveLength(6)
      expect(running(on(shares, id), 4)).toBe(2)
    }
  })

  it('gives a bigger screen more', () => {
    const shares = shareSessions(some(30, 6), [screen('main'), screen('w', 2000)], NONE)
    expect(on(shares, 'w')).toHaveLength(20)
    expect(running(on(shares, 'w'), 6)).toBe(4)
  })

  it('puts every session on exactly one screen', () => {
    for (let screens = 1; screens <= 4; screens++) {
      for (let count = 0; count <= 60; count++) {
        const ids = ['main', 'a', 'b', 'c'].slice(0, screens)
        const shares = shareSessions(some(count, count >> 2), ids.map((id) => screen(id)), NONE)
        expect(shares.size).toBe(count)
        expect([...shares.values()].every((id) => ids.includes(id))).toBe(true)
      }
    }
  })

  it('leaves sessions where they are when they start, stop, come or go', () => {
    const screens = [screen('main'), screen('w')]
    const before = shareSessions(some(12, 4), screens, NONE)
    expect(moved(before, shareSessions(some(12, 9), screens, before))).toEqual([])
    expect(moved(before, shareSessions(some(20, 4), screens, before))).toEqual([])
    expect(moved(before, shareSessions(some(7, 4), screens, before))).toEqual([])
  })

  it("moves only a lost screen's sessions, and as few as it can for a new one", () => {
    const three = [screen('main'), screen('a'), screen('b')]
    const before = shareSessions(some(12, 3), three, NONE)
    const without = shareSessions(some(12, 3), three.slice(0, 2), before)
    expect(moved(before, without).sort()).toEqual(on(before, 'b').sort())
    const again = shareSessions(some(12, 3), three, without)
    expect(moved(without, again)).toHaveLength(4)
    expect(on(again, 'b')).toHaveLength(4)
    expect(running(on(again, 'b'), 3)).toBe(1)
  })

  it('gives the main window everything when it is alone', () => {
    expect(on(shareSessions(some(5, 2), [screen('main')], NONE), 'main')).toHaveLength(5)
  })
})
