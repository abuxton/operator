import { describe, expect, it } from 'vitest'
import { blend, EMPTY_LAYOUT, fillBetween, layoutDownpour, layoutMonitors, sameLayout, type Area, type Layout } from './rain-layout'
import type { StreamGroup, WorkloadStream } from './workload'

const KINDS: WorkloadStream['kind'][] = ['main', 'where', 'state', 'doing', 'context']
const group = (index: number, status: StreamGroup['status'], streams: number): StreamGroup => ({
  key: `s${index}`, agent: 'acme', status, stale: false, activeAt: index, waiting: false, parts: [],
  streams: KINDS.slice(0, streams).map((kind, i) => ({
    id: `${kind}${i}`, kind, label: kind, speed: 1, length: 0.5, brightness: 1, link: { to: 'session', key: `s${index}` },
  })),
})
/** The first `running` run, and the others are idle and ended in turn. */
const some = (count: number, running = Math.ceil(count / 3)) => Array.from({ length: count }, (_, i) =>
  (i < running ? group(i, 'running', 5) : i % 2 ? group(i, 'idle', 5) : group(i, 'ended', 1)))
const LAYOUTS = { layoutDownpour, layoutMonitors }
const AREAS: [number, number][] = [[320, 480], [390, 760], [700, 500], [1200, 750], [2560, 1440], [5120, 1440]]
const area = (width: number, height: number): Area => ({ width, height })
const at = (layout: Layout, key: string) => layout.groups.find((each) => each.key === key)
const size = ({ width, height }: Area) => width * height

describe.each(Object.entries(LAYOUTS))('%s', (_, arrange) => {
  it.each(AREAS)('fits everything in %i by %i, or counts it', (width, height) => {
    for (const count of [1, 9, 60]) {
      for (const density of [0.6, 1, 1.6]) {
        const { groups, hiddenSessions } = arrange(some(count), area(width, height), density)
        expect(groups.length + hiddenSessions).toBe(count)
        expect(groups.length).toBeGreaterThan(0)
        groups.forEach((a, i) => {
          expect(Math.min(a.x, a.y)).toBeGreaterThanOrEqual(0)
          expect(a.x + a.width).toBeLessThanOrEqual(width + 0.01)
          expect(a.y + a.height).toBeLessThanOrEqual(height + 0.01)
          if (a.form === 'streams') {
            expect(a.streamIds[0]).toBe('main0')
            expect(a.cell).toBeGreaterThanOrEqual(10)
            expect(a.cell).toBeLessThanOrEqual(26)
            expect(a.cell * a.streamIds.length).toBeLessThanOrEqual(a.width)
          }
          for (const b of groups.slice(i + 1)) {
            const apart = a.x + a.width <= b.x + 0.01 || b.x + b.width <= a.x + 0.01 || a.y + a.height <= b.y + 0.01 || b.y + b.height <= a.y + 0.01
            expect(apart, `${a.key} and ${b.key}`).toBe(true)
          }
        })
      }
    }
  })

  it('is empty without room or sessions', () => {
    expect(arrange(some(3), area(0, 0), 1)).toEqual({ groups: [], hiddenSessions: 3 })
    expect(arrange([], area(800, 600), 1)).toEqual(EMPTY_LAYOUT)
  })

  it("doesn't move a session that only gets busier", () => {
    const before = some(9)
    const after = before.map((each, i) => (i === 5 ? { ...each, activeAt: 999, streams: each.streams.map((stream) => ({ ...stream, speed: 1, brightness: 1 })) } : each))
    expect(arrange(after, area(1200, 750), 1)).toEqual(arrange(before, area(1200, 750), 1))
  })

  it('arranges 60 sessions quickly', () => {
    const groups = some(60)
    for (let i = 0; i < 30; i++) arrange(groups, area(1200, 750), 1)
    const start = performance.now()
    for (let i = 0; i < 20; i++) arrange(groups, area(1200, 750), 1)
    // 2 ms on a desk. CI machines are slower, so this only catches something much worse.
    expect((performance.now() - start) / 20).toBeLessThan(8)
  })
})

describe('sessions that wait for the person', () => {
  /** One waits, and did something longest ago of all. */
  const among = (count: number, status: StreamGroup['status']) =>
    Array.from({ length: count }, (_, i) => ({ ...group(i, i ? 'running' : status, 5), waiting: i === 0 }))

  it.each(['running', 'idle'] as const)('stay in sight when the others don’t all fit, while %s', (status) => {
    for (const [name, arrange] of Object.entries(LAYOUTS)) {
      const layout = arrange(among(400, status), area(1000, 600), 1)
      expect(layout.hiddenSessions, name).toBeGreaterThan(0)
      expect(at(layout, 's0')?.form, name).toBe('streams')
    }
  })

  it('keep their streams in Monitors, where other quiet sessions turn into titles', () => {
    for (const count of [8, 12, 20, 40]) {
      const list = Array.from({ length: count }, (_, i) => ({ ...group(i, i % 3 ? 'idle' : 'running', 5), waiting: i === 1 }))
      expect(at(layoutMonitors(list, area(1000, 600), 1), 's1')?.form, String(count)).toBe('streams')
    }
  })

  it('turn into titles only when more of them wait than there is room for', () => {
    const list = Array.from({ length: 70 }, (_, i) => ({ ...group(i, 'running', 5), waiting: true }))
    const layout = layoutMonitors(list, area(1000, 600), 1)
    expect(layout.hiddenSessions).toBe(0)
    const keys = (form: string) => layout.groups.filter((each) => each.form === form).map(({ key }) => Number(key.slice(1)))
    expect(new Set([...keys('streams'), ...keys('title')]).size).toBe(70)
    expect(keys('streams').length).toBeGreaterThan(20)
    expect(Math.min(...keys('streams'))).toBeGreaterThan(Math.max(...keys('title')))
    // And still no session twice, and none outside, when not even titles have room for them all.
    const many = layoutMonitors(Array.from({ length: 300 }, (_, i) => ({ ...group(i, 'running', 5), waiting: true })), area(1000, 600), 1)
    expect(new Set(many.groups.map(({ key }) => key)).size + many.hiddenSessions).toBe(300)
    expect(many.groups.every(({ y, height }) => y + height <= 600)).toBe(true)
  })
})

describe('Downpour', () => {
  it('stacks into bands when it is narrow', () => {
    const bands = (width: number) => new Set(layoutDownpour(some(9), area(width, 700), 1).groups.map(({ y }) => y)).size
    expect(bands(400)).toBeGreaterThanOrEqual(2)
    expect(bands(1200)).toBe(1)
  })

  it('leaves out where it runs first, its state last, and no session while another has more than its main stream', () => {
    const kinds = (width: number) => {
      const layout = layoutDownpour(some(20, 20), area(width, 230), 1)
      return { hidden: layout.hiddenSessions, kinds: new Set(layout.groups.flatMap(({ streamIds }) => streamIds.map((id) => id.replace(/\d/, '')))) }
    }
    expect(kinds(1200).kinds.has('where')).toBe(true)
    expect(kinds(1000)).toEqual({ hidden: 0, kinds: new Set(['main', 'state', 'doing', 'context']) })
    expect(kinds(900)).toEqual({ hidden: 0, kinds: new Set(['main', 'state', 'doing']) })
    expect(kinds(620)).toEqual({ hidden: 0, kinds: new Set(['main', 'state']) })
    expect(kinds(420)).toEqual({ hidden: 0, kinds: new Set(['main']) })
    const tight = kinds(120)
    expect(tight.hidden).toBeGreaterThan(0)
    expect(tight.kinds).toEqual(new Set(['main']))
  })
})

describe('Monitors', () => {
  it('gives running sessions more room', () => {
    const { groups } = layoutMonitors(some(9, 4), area(1200, 750), 1)
    expect(groups.every(({ form }) => form === 'streams')).toBe(true)
    const running = groups.filter(({ key }) => Number(key.slice(1)) < 4)
    const quiet = groups.filter(({ key }) => Number(key.slice(1)) >= 4)
    expect(Math.min(...running.map(size))).toBeGreaterThan(Math.max(...quiet.map(size)))
  })

  it('turns ended sessions into titles first, then idle ones, and running ones never', () => {
    const forms = (width: number, height: number) => {
      const seen: Record<string, Set<string>> = { running: new Set(), idle: new Set(), ended: new Set() }
      const list = Array.from({ length: 24 }, (_, i) => group(i, i < 4 ? 'running' : i < 8 ? 'idle' : 'ended', 4))
      const layout = layoutMonitors(list, area(width, height), 1)
      for (const { key, form } of layout.groups) seen[list.find((each) => each.key === key)!.status].add(form)
      return { running: seen.running, idle: seen.idle, ended: seen.ended, hidden: layout.hiddenSessions }
    }
    expect(forms(1200, 750)).toEqual({ running: new Set(['streams']), idle: new Set(['streams']), ended: new Set(['streams']), hidden: 0 })
    expect(forms(560, 400)).toEqual({ running: new Set(['streams']), idle: new Set(['streams']), ended: new Set(['title']), hidden: 0 })
    expect(forms(440, 420)).toEqual({ running: new Set(['streams']), idle: new Set(['title']), ended: new Set(['title']), hidden: 0 })
    const tight = forms(320, 240)
    expect(tight.running).toEqual(new Set(['streams']))
    expect(tight.hidden).toBeGreaterThan(0)
  })
})

describe('moving between layouts', () => {
  const a = layoutDownpour(some(6), area(1200, 750), 1)
  const b = layoutMonitors(some(9), area(1200, 750), 1)

  it('begins at one and ends at the other', () => {
    for (const stagger of [0, 0.5]) {
      expect(blend(a, b, 0, stagger)).toEqual(a)
      expect(blend(a, b, 1, stagger)).toEqual(b)
    }
  })

  it('is between them on the way, and fades what is in only one', () => {
    const half = blend(a, b, 0.5)
    expect(at(half, 's1')!.x).toBeCloseTo((at(a, 's1')!.x + at(b, 's1')!.x) / 2)
    expect(at(half, 's8')).toMatchObject({ x: at(b, 's8')!.x, opacity: 0.5 })
    expect(at(blend(b, a, 0.5), 's8')).toMatchObject({ x: at(b, 's8')!.x, opacity: 0.5 })
  })

  it('can turn round half-way', () => {
    const half = blend(a, b, 0.5)
    expect(at(blend(half, a, 0.5), 's8')!.opacity).toBe(0.25)
  })

  it('knows when nothing moves', () => {
    expect(sameLayout(a, layoutDownpour(some(6), area(1200, 750), 1))).toBe(true)
    expect(sameLayout(a, layoutDownpour(some(6), area(1201, 750), 1))).toBe(false)
    expect(sameLayout(a, b)).toBe(false)
  })
})

describe('filler', () => {
  it('fills a gap from edge to edge, evenly, with columns about as wide as a stream', () => {
    for (const gap of [30, 77, 300, 1003]) {
      const columns = fillBetween(50, 50 + gap, 20)
      const pitch = gap / columns.length
      expect(pitch).toBeGreaterThan(20 * 0.7)
      expect(pitch).toBeLessThan(20 * 1.5)
      expect(columns[0] + 10 - 50).toBeCloseTo(pitch / 2)
      expect(50 + gap - (columns.at(-1)! + 10)).toBeCloseTo(pitch / 2)
    }
  })

  it('leaves the half column beside each session when sessions are packed', () => {
    expect(fillBetween(0, 10, 20)).toEqual([])
    expect(fillBetween(10, 0, 20)).toEqual([])
  })
})
