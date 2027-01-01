import { describe, expect, it } from 'vitest'
import type { ThreadRecord } from './contract'
import { EMPTY_META, type Session } from './merge'
import { toGroups, workloadSummary } from './workload'

const NOW = new Date(2026, 0, 15, 12).getTime()
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const ago = (ms: number) => new Date(NOW - ms).toISOString()

const session = (key: string, over: Partial<Session> = {}): Session => ({
  key, agent: 'acme', platforms: ['acme/cli'], badges: [], folderTags: [], displayTitle: key, meta: EMPTY_META, stale: false,
  can: { detail: true, archive: false, remove: false, reveal: false },
  createdAt: ago(5 * HOUR), updatedAt: ago(0),
  status: 'running', kind: 'coding', promptCount: 1, toolsUsed: [], agentTypes: [], models: [], ...over,
})
const thread = (kind: ThreadRecord['kind'], id: string, over: Partial<ThreadRecord> = {}): ThreadRecord =>
  ({ id, kind, label: id, running: true, count: 3, lastAt: ago(0), ...over })
const busy = [thread('skill', 's'), thread('subagent', 'a'), thread('files', 'files'), thread('subagent', 'b', { lastAt: ago(1000) }), thread('tools', 'tools')]
const groups = (sessions: Session[], windowHours = 24) => toGroups(sessions, NOW, { windowHours })
const streams = (over: Partial<Session>) => groups([session('one', over)])[0].streams
/** Without those that only say what the session is about. */
const working = (over: Partial<Session>) => streams(over).filter(({ kind }) => kind !== 'about')

describe('which streams a session has', () => {
  it('has the conversation, tools, files, subagents and skills, in that order', () => {
    expect(streams({ threads: busy }).map(({ id }) => id)).toEqual(['main', 'tools:tools', 'files:files', 'subagent:a', 'subagent:b', 'skill:s'])
      })

  it('has at least 3, filled up with what the session is about', () => {
    const labels = (over: Partial<Session>) => streams(over).map(({ label }) => label)
    const about = { repository: 'demo/tide-api', branch: 'main', models: ['m1'], promptCount: 7 }
    expect(labels(about)).toEqual(['one', 'demo/tide-api', 'main'])
    expect(labels({ ...about, status: 'ended', threads: busy })).toEqual(['one', 'demo/tide-api', 'main'])
    expect(labels({ ...about, threads: [thread('tools', 'tools')] })).toEqual(['one', 'tools 3', 'demo/tide-api'])
    expect(labels({ cwd: '/work/harbour-web/' })).toEqual(['one', 'harbour-web', '1 prompt'])
    expect(labels({ cwd: 'C:\\work\\harbour-web', promptCount: 2, models: ['m1'] })).toEqual(['one', 'harbour-web', 'm1'])
    expect(labels({ promptCount: 2 })).toEqual(['one', '2 prompts', 'running'])
    // Some agents don't say, so none isn't worth a stream.
    expect(labels({ promptCount: 0, models: ['m'] })).toEqual(['one', 'm', 'running'])
    expect(streams(about)[1]).toMatchObject({ id: 'about:project', kind: 'about', link: { to: 'session', key: 'one' } })
  })

  it('keeps the 5 most recent of its subagents and skills', () => {
    const threads = [
      thread('tools', 'tools'), thread('files', 'files'),
      ...Array.from({ length: 9 }, (_, i) => thread('subagent', `a${i}`, { running: false, lastAt: ago((i + 1) * 1000) })),
      ...Array.from({ length: 3 }, (_, i) => thread('skill', `s${i}`, { lastAt: ago(i * 1000 + 2500) })),
    ]
    expect(streams({ threads }).map(({ label }) => label)).toEqual(['one', 'tools 3', 'files 3', 'a0', 'a1', 'a2', 's0', 's1'])
  })

  it('keeps a finished subagent for 10 minutes', () => {
    const finished = (minutes: number) => working({ threads: [thread('subagent', 'a', { running: false, lastAt: ago(minutes * MINUTE) })] })
    expect(finished(9)).toHaveLength(2)
    expect(finished(11)).toHaveLength(1)
    expect(working({ threads: [thread('subagent', 'a', { lastAt: ago(HOUR) })] })).toHaveLength(2)
  })

  it('links each stream to its part of the session', () => {
    expect(streams({ threads: busy }).map(({ link }) => link)).toEqual([
      { to: 'session', key: 'one' },
      { to: 'session', key: 'one', anchor: 'session-tools' },
      { to: 'session', key: 'one', anchor: 'session-files' },
      { to: 'session', key: 'one', anchor: 'session-subagent-a' },
      { to: 'session', key: 'one', anchor: 'session-subagent-b' },
      { to: 'skill', name: 's', agent: 'acme' },
    ])
  })
})

describe('which sessions fall', () => {
  it('takes running ones, and those active in the window, by when they began', () => {
    const list = groups([
      session('new', { createdAt: ago(HOUR) }),
      session('edge', { status: 'idle', createdAt: ago(30 * HOUR), updatedAt: ago(24 * HOUR) }),
      session('over', { status: 'idle', updatedAt: ago(24 * HOUR + 1) }),
      session('long', { createdAt: ago(99 * HOUR), updatedAt: ago(50 * HOUR) }),
    ])
    expect(list.map(({ key }) => key)).toEqual(['long', 'edge', 'new'])
  })
})

describe('how a stream falls', () => {
  it('is fast while it works, and slowest when it has ended or is stale, but never still', () => {
    const speeds = (over: Partial<Session>) => working(over).map(({ speed }) => speed)
    expect(speeds({ threads: busy })).toEqual([1, 1, 1, 1, 1, 1])
    const old = busy.map((each) => ({ ...each, running: false, lastAt: ago(2 * MINUTE) }))
    expect(speeds({ status: 'idle', threads: old })).toEqual([0.25, 0.1, 0.1, 0.1, 0.1, 0.1])
    expect(speeds({ status: 'unknown' })).toEqual([0.1])
    expect(speeds({ status: 'ended' })).toEqual([0.05])
    expect(streams({ status: 'idle' }).map(({ speed }) => speed)).toEqual([0.25, 0.25, 0.25])
    expect(speeds({ threads: busy, stale: true })).toEqual([0.05, 0.05, 0.05, 0.05, 0.05, 0.05])
  })

  it('is as long as the context used, or as what it counts', () => {
    const length = (over: Partial<Session>) => streams(over)[0].length
    expect(length({})).toBe(0.3)
    expect(length({ context: { peak: 0, window: 100, estimated: false } })).toBeCloseTo(0.15)
    expect(length({ context: { peak: 150, window: 100, estimated: false } })).toBe(1)
    const tools = (count?: number) => streams({ threads: [thread('tools', 't', { count })] })[1].length
    expect(tools(undefined)).toBeCloseTo(0.15)
    expect(tools(9)).toBeCloseTo(0.15 + 1 / 3)
    expect(tools(1e6)).toBe(1)
  })

  it('dims from the last minute to the edge of the window, the main stream never below the others', () => {
    const brightness = (over: Partial<Session>) => working(over).map((each) => each.brightness)
    expect(brightness({ updatedAt: ago(-HOUR) })).toEqual([1])
    expect(brightness({ updatedAt: ago(MINUTE) })).toEqual([1])
    expect(brightness({ status: 'idle', updatedAt: ago(24 * HOUR) })[0]).toBeCloseTo(0.25)
    expect(brightness({ status: 'idle', updatedAt: ago(5 * HOUR), threads: [thread('tools', 't')] })).toEqual([1, 1])
  })
})

it('sums the tokens of the local day, and says which agents report them', () => {
  const daily = (...days: [string, number][]) => days.map(([date, tokens]) => ({ date, inputTokens: tokens, outputTokens: 1 }))
  expect(workloadSummary([session('a')], NOW)).toEqual({ running: 1, tokensToday: null, covers: [] })
  expect(workloadSummary([
    session('a', { daily: daily(['2026-01-15', 10], ['2026-01-14', 500]) }),
    session('b', { agent: 'beta', status: 'idle' }),
    session('c', { status: 'ended', daily: [] }),
  ], NOW)).toEqual({ running: 1, tokensToday: 11, covers: ['acme'] })
})

it('counts a rough total towards the tokens of the day', () => {
  const daily = [{ date: '2026-01-15', totalTokens: 40, estimated: true as const }]
  expect(workloadSummary([session('a', { daily })], NOW).tokensToday).toBe(40)
})
