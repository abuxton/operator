import { afterEach, describe, expect, it } from 'vitest'
import {
  activityGrid, byDay, byHour, byModel, byProject, byWeekday, countOnce, firstDay, inRange, lastDays, localDay, outsideRange, tokensIn, usageTotals, type Counted,
} from './stats'

const session = (key: string, over: Partial<Counted> = {}): Counted => ({
  key, agent: key.split(':')[0], platforms: ['acme/cli'], createdAt: '2026-01-05T10:00:00.000Z', updatedAt: '2026-01-05T11:00:00.000Z', ...over,
})
const day = (date: string, inputTokens = 0, outputTokens = 0) => ({ date, inputTokens, outputTokens })
const usage = (over: Partial<NonNullable<Counted['usage']>> = {}) =>
  ({ inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheCreationTokens: 0, byModel: [], ...over })
const model = (name: string, outputTokens: number, costUSD?: number) =>
  ({ model: name, costUSD, inputTokens: 1, outputTokens, cacheReadTokens: 2, cacheCreationTokens: 3 })
const ALL = { from: null, to: '2026-12-31' }

describe('ranges', () => {
  it('counts back from today', () => {
    expect(lastDays(1, '2026-03-01')).toEqual({ from: '2026-03-01', to: '2026-03-01' })
    expect(lastDays(7, '2026-03-02')).toEqual({ from: '2026-02-24', to: '2026-03-02' })
  })

  it('holds the sessions active in it, by their days or else by their first and last', () => {
    const sessions = [
      session('acme:a', { daily: [day('2026-01-01'), day('2026-01-09')] }),
      session('acme:b', { createdAt: '2026-01-03T12:00:00.000Z', updatedAt: '2026-01-08T12:00:00.000Z' }),
    ]
    const keys = (from: string, to: string) => inRange(sessions, { from, to }).map(({ key }) => key)
    expect(keys('2026-01-09', '2026-01-10')).toEqual(['acme:a'])
    expect(keys('2026-01-08', '2026-01-08')).toEqual(['acme:b'])
    expect(keys('2026-01-04', '2026-01-07')).toEqual([])
    expect(inRange(sessions, ALL)).toHaveLength(2)
  })
})

describe('countOnce', () => {
  it('prefers what is on disk to what was remembered', () => {
    const live = session('acme:a', { daily: [day('2026-01-05', 1, 1)] })
    expect(countOnce([live], [session('acme:a'), session('acme:b')])).toEqual([live, session('acme:b')])
  })
})

describe('tokensIn', () => {
  it('adds up the days in the range, and keeps rough totals apart', () => {
    const sessions = [
      session('acme:a', { daily: [day('2026-01-01', 100, 10), day('2026-01-02', 200, 20)] }),
      session('beta:b', { daily: [{ date: '2026-01-02', totalTokens: 7, estimated: true }] }),
      session('acme:c', { createdAt: '2026-01-02T12:00:00.000Z' }),
    ]
    expect(tokensIn(sessions, { from: '2026-01-02', to: '2026-01-02' })).toEqual({ input: 200, output: 20, rough: 7, undated: { input: 0, output: 0 } })
    expect(tokensIn(sessions, ALL)).toEqual({ input: 300, output: 30, rough: 7, undated: { input: 0, output: 0 } })
    expect(tokensIn([], ALL)).toEqual({ input: 0, output: 0, rough: 0, undated: { input: 0, output: 0 } })
  })
})

describe('tokens without a day', () => {
  const sessions = [
    // 3 of its output and 20 of its input are only in its totals.
    session('acme:a', { cwd: '/app', daily: [day('2026-01-01', 100, 10), day('2026-01-02', 200, 20)], usage: usage({ inputTokens: 20, cacheReadTokens: 300, outputTokens: 33, byModel: [
      { model: 'large', inputTokens: 20, cacheReadTokens: 300, cacheCreationTokens: 0, outputTokens: 33 }] }) }),
  ]

  it('count in a range that holds the whole session, and by project too', () => {
    expect(tokensIn(sessions, ALL)).toEqual({ input: 320, output: 33, rough: 0, undated: { input: 20, output: 3 } })
    expect(byProject(sessions, ALL, 'output')[0].tokens).toBe(33)
    expect(byModel(sessions, 'output')[0].tokens).toBe(33)
    expect(outsideRange(sessions, ALL, 'output')).toBe(0)
  })

  it('stay out of a range that holds only part of it', () => {
    const range = { from: '2026-01-02', to: '2026-01-02' }
    expect(tokensIn(sessions, range)).toEqual({ input: 200, output: 20, rough: 0, undated: { input: 0, output: 0 } })
    expect(byProject(sessions, range, 'output')[0].tokens).toBe(20)
    // What the models have and the range doesn't.
    expect(outsideRange(sessions, range, 'output')).toBe(13)
    expect(outsideRange(sessions, range, 'input')).toBe(120)
  })

  it('are all of them for a session without daily numbers', () => {
    expect(tokensIn([session('acme:a', { usage: usage({ outputTokens: 5 }) })], ALL)).toMatchObject({ output: 5, undated: { output: 5 } })
  })
})

describe('usageTotals', () => {
  it('gives no cost when none was reported, which is not the same as zero', () => {
    expect(usageTotals([session('acme:a', { usage: usage() })])).toMatchObject({ costUSD: null, withCost: 0, withoutCost: 1 })
    expect(usageTotals([session('acme:a', { usage: usage({ totalCostUSD: 0 }) })])).toMatchObject({ costUSD: 0, withCost: 1, withoutCost: 0 })
  })

  it("counts a session's cost once, however many days it ran", () => {
    const long = session('acme:a', { daily: [day('2026-01-01'), day('2026-01-02'), day('2026-01-03')], usage: usage({ totalCostUSD: 2 }) })
    expect(usageTotals([long, session('acme:b')])).toMatchObject({ costUSD: 2, withCost: 1, withoutCost: 1 })
    expect(activityGrid([long], 1, '2026-01-04').filter(({ count }) => count === 1).map(({ date }) => date)).toEqual(['2026-01-01', '2026-01-02', '2026-01-03'])
  })

  it('gives the share of input that came from the cache', () => {
    expect(usageTotals([session('acme:a', { usage: usage({ inputTokens: 5, cacheReadTokens: 75, cacheCreationTokens: 20, outputTokens: 999 }) })]).cacheReadShare).toBe(0.75)
  })

  it('divides nothing by zero', () => {
    expect(usageTotals([])).toEqual({ costUSD: null, withCost: 0, withoutCost: 0, withUsage: 0, cacheReadShare: null })
  })
})

describe('byDay', () => {
  it('fills in the empty days, per agent', () => {
    const sessions = [
      session('acme:a', { daily: [day('2026-02-27', 5, 1), day('2026-03-01', 6, 2)] }),
      session('acme:b', { daily: [day('2026-03-01', 7, 3)] }),
      session('beta:c', { daily: [{ date: '2026-03-01', totalTokens: 40, estimated: true }, day('2025-01-01', 1, 1)] }),
    ]
    expect(byDay(sessions, { from: '2026-02-27', to: '2026-03-01' }, 'output')).toEqual([
      { date: '2026-02-27', perAgent: { acme: 1 }, estimated: [] },
      { date: '2026-02-28', perAgent: {}, estimated: [] },
      { date: '2026-03-01', perAgent: { acme: 5, beta: 40 }, estimated: ['beta'] },
    ])
    expect(byDay(sessions, { from: '2026-03-01', to: '2026-03-01' }, 'input')[0].perAgent).toEqual({ acme: 13, beta: 40 })
  })

  it('starts at the first day there is when the range has no start', () => {
    const sessions = [session('acme:a', { daily: [day('2026-01-03', 1, 1), day('2026-01-02', 1, 1)] })]
    expect(firstDay(sessions)).toBe('2026-01-02')
    expect(byDay(sessions, { from: null, to: '2026-01-04' }, 'output').map(({ date }) => date)).toEqual(['2026-01-02', '2026-01-03', '2026-01-04'])
    expect(byDay([], ALL, 'output')).toEqual([])
  })
})

describe('with daylight saving', () => {
  const zone = process.env.TZ
  afterEach(() => { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone })

  it('has each day once on both sides of a change', () => {
    process.env.TZ = 'Europe/London'
    expect(localDay('2026-03-29T23:30:00.000Z')).toBe('2026-03-30')
    for (const [from, to] of [['2026-03-28', '2026-03-31'], ['2026-10-24', '2026-10-27']]) {
      const dates = byDay([], { from, to }, 'output').map(({ date }) => date)
      expect(dates).toHaveLength(4)
      expect(new Set(dates).size).toBe(4)
    }
  })
})

describe('byProject', () => {
  it('adds up each folder, largest first, and tells folders with one name apart', () => {
    const sessions = [
      session('acme:a', { cwd: '/home/dev/app', daily: [day('2026-01-01', 1, 10)], usage: usage({ totalCostUSD: 1 }) }),
      session('acme:b', { cwd: '/home/dev/app/', daily: [day('2026-01-01', 1, 10), day('2025-01-01', 1, 500)] }),
      session('acme:c', { cwd: '/work/app', daily: [day('2026-01-01', 900, 30)] }),
      session('acme:d', { cwd: 'C:\\code\\tool', daily: [day('2026-01-01', 1, 1)] }),
      session('acme:e', { daily: [day('2026-01-01', 1, 2)] }),
    ]
    const range = { from: '2026-01-01', to: '2026-01-01' }
    expect(byProject(sessions, range, 'output')).toEqual([
      { id: '/work/app', name: 'work/app', tokens: 30, rough: false, costUSD: null, sessions: 1 },
      { id: '/home/dev/app', name: 'dev/app', tokens: 20, rough: false, costUSD: 1, sessions: 2 },
      { id: '', name: 'No folder', tokens: 2, rough: false, costUSD: null, sessions: 1 },
      { id: 'C:\\code\\tool', name: 'tool', tokens: 1, rough: false, costUSD: null, sessions: 1 },
    ])
    expect(byProject(sessions, range, 'input')[0]).toMatchObject({ id: '/work/app', tokens: 900 })
  })
})

describe('byModel', () => {
  it('adds up each model over whole sessions, largest first', () => {
    const sessions = [
      session('acme:a', { usage: usage({ byModel: [model('small', 5), model('large', 4, 1)] }) }),
      session('acme:b', { usage: usage({ byModel: [model('large', 4, 2)] }) }),
      session('acme:c'),
    ]
    expect(byModel(sessions, 'output')).toEqual([
      { id: 'large', name: 'large', tokens: 8, rough: false, costUSD: 3, sessions: 2 },
      { id: 'small', name: 'small', tokens: 5, rough: false, costUSD: null, sessions: 1 },
    ])
    expect(byModel(sessions, 'input')[0]).toMatchObject({ id: 'large', tokens: 12 })
  })
})

describe('activityGrid', () => {
  it('has whole weeks from a Monday, up to today', () => {
    const grid = activityGrid([], 52, '2027-01-01')
    expect(grid[0]).toEqual({ date: '2026-01-05', count: 0, level: 0 })
    expect(grid.at(-1)!.date).toBe('2027-01-01')
    expect(grid).toHaveLength(51 * 7 + 5)
  })

  it('has 29 February in a leap year', () => {
    expect(activityGrid([], 52, '2028-06-01').filter(({ date }) => date === '2028-02-29')).toHaveLength(1)
  })

  it('gives a busier day a higher level, and a quiet month no top level', () => {
    const on = (date: string, count: number) => Array.from({ length: count }, (_, n) => session(`acme:${date}-${n}`, { daily: [day(date)] }))
    const levels = (...days: [string, number][]) =>
      activityGrid(days.flatMap(([date, count]) => on(date, count)), 1, '2026-01-11').map(({ level }) => level)
    expect(levels(['2026-01-05', 1], ['2026-01-06', 9], ['2026-01-07', 20])).toEqual([1, 2, 4, 0, 0, 0, 0])
    expect(levels(['2026-01-05', 1])).toEqual([1, 0, 0, 0, 0, 0, 0])
  })
})

describe('byHour and byWeekday', () => {
  it('counts when sessions started, and the days they were active', () => {
    const start = new Date(2026, 0, 5, 14, 30).toISOString()
    const sessions = [session('acme:a', { createdAt: start, updatedAt: start, daily: [day('2026-01-05'), day('2026-01-11')] })]
    const range = { from: '2026-01-05', to: '2026-01-11' }
    expect(byHour(sessions, range)[14]).toBe(1)
    expect(byHour(sessions, range).reduce((sum, count) => sum + count)).toBe(1)
    expect(byHour(sessions, { from: '2026-01-06', to: '2026-01-11' })[14]).toBe(0)
    // Monday first.
    expect(byWeekday(sessions, range)).toEqual([1, 0, 0, 0, 0, 0, 1])
  })
})
