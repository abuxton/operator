import { expect, it } from 'vitest'
import { layoutDownpour } from '../../core/rain-layout'
import type { StreamGroup } from '../../core/workload'
import { arrangeLive, createLive, stepLive } from './live'

const group = (key: string, speeds: number[]): StreamGroup => ({
  key, agent: 'acme', status: 'running', stale: false, activeAt: 0,
  streams: speeds.map((speed, i) => ({ id: `t${i}`, kind: i ? 'tools' : 'main', label: 'x', speed, length: 0.5, brightness: 1, link: { to: 'session', key } })),
})
const place = (groups: StreamGroup[]) => layoutDownpour(groups, { width: 800, height: 600 }, 1)
const arranged = (...groups: StreamGroup[]) => {
  const live = createLive()
  arrangeLive(live, groups, place(groups))
  return live
}
const run = (live: ReturnType<typeof createLive>, ms: number, hot: string | null = null) => {
  for (let at = 0; at < ms; at += 33) stepLive(live, 33, 1, hot)
}
const stream = (live: ReturnType<typeof createLive>, key: string, id: string) => live.streams.get(`${key} ${id}`)!

it('falls faster the faster its target, and not at all at 0', () => {
  const live = arranged(group('a', [1, 0.25, 0]))
  const before = [0, 1, 2].map((i) => stream(live, 'a', `t${i}`).travel)
  run(live, 1000)
  const [fast, slow, still] = [0, 1, 2].map((i) => stream(live, 'a', `t${i}`).travel - before[i])
  expect(fast).toBeGreaterThan(slow * 1.5)
  expect(slow).toBeGreaterThan(0)
  expect(still).toBe(0)
})

it('stands still while its session is decoded, and the others fall on', () => {
  const live = arranged(group('a', [1]), group('b', [1]))
  const before = ['a', 'b'].map((key) => stream(live, key, 't0').travel)
  run(live, 500, 'a')
  expect(stream(live, 'a', 't0').travel).toBe(before[0])
  expect(stream(live, 'b', 't0').travel).toBeGreaterThan(before[1])
})

it('starts whole, then fades streams in and out over about a second', () => {
  const live = arranged(group('a', [1, 1]))
  expect(stream(live, 'a', 't1').shown).toBe(1)
  const more = [group('a', [1, 1, 1])]
  arrangeLive(live, more, place(more))
  expect(stream(live, 'a', 't2').shown).toBe(0)
  run(live, 300)
  expect(stream(live, 'a', 't2').shown).toBeGreaterThan(0.3)
  expect(stream(live, 'a', 't2').shown).toBeLessThan(1)
  run(live, 1200)
  expect(stream(live, 'a', 't2').shown).toBeGreaterThan(0.98)
  const fewer = [group('a', [1])]
  arrangeLive(live, fewer, place(fewer))
  expect(stream(live, 'a', 't2').shown).toBeGreaterThan(0.98)
  run(live, 2500)
  expect([...live.streams.keys()]).toEqual(['a t0'])
})

it('changes speed without a jump, and keeps its place', () => {
  const live = arranged(group('a', [0.1]))
  const before = stream(live, 'a', 't0').velocity
  const faster = [group('a', [1])]
  arrangeLive(live, faster, place(faster))
  expect(stream(live, 'a', 't0').velocity).toBe(before)
  run(live, 33)
  expect(stream(live, 'a', 't0').velocity).toBeLessThan(before * 3)
  run(live, 1500)
  expect(stream(live, 'a', 't0').velocity).toBeGreaterThan(12)
})

it('forgets sessions that are gone', () => {
  const live = arranged(group('a', [1]), group('b', [1]))
  arrangeLive(live, [], place([]))
  run(live, 2500)
  expect([live.streams.size, live.columns.size]).toEqual([0, 0])
})
