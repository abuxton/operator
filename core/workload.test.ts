import { describe, expect, it } from 'vitest'
import type { ThreadRecord } from './contract'
import { EMPTY_META, type Session } from './merge'
import { streamLink, toGroups, workloadSummary } from './workload'

const NOW = new Date(2026, 0, 15, 12).getTime()
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const ago = (ms: number) => new Date(NOW - ms).toISOString()

const session = (key: string, over: Partial<Session> = {}): Session => ({
  key, agent: 'acme', platforms: ['acme/cli'], badges: [], folderTags: [], displayTitle: key, meta: EMPTY_META, stale: false, archived: false,
  can: { detail: true, archive: false, remove: false, reveal: false },
  createdAt: ago(5 * HOUR), updatedAt: ago(0),
  status: 'running', kind: 'coding', promptCount: 1, toolsUsed: [], agentTypes: [], models: [], ...over,
})
const thread = (kind: ThreadRecord['kind'], id: string, over: Partial<ThreadRecord> = {}): ThreadRecord =>
  ({ id, kind, label: id, running: true, count: 3, lastAt: ago(0), ...over })
const busy = [thread('skill', 's'), thread('subagent', 'a'), thread('files', 'files'), thread('subagent', 'b', { lastAt: ago(1000) }), thread('tools', 'tools')]
const groups = (sessions: Session[], windowHours = 24) => toGroups(sessions, NOW, { windowHours })
const streams = (over: Partial<Session>) => groups([session('one', over)])[0].streams
const parts = (over: Partial<Session>) => groups([session('one', over)])[0].parts

describe('what a session falls as', () => {
  it('is always five streams: the conversation, where it runs, its state, what it is doing and its context', () => {
    const marks = (over: Partial<Session>) => streams(over).map(({ id, mark }) => [id, mark])
    expect(marks({ where: 'editor', turn: 'working', doing: 'editing', threads: busy, context: { peak: 90, window: 100, estimated: false } }))
      .toEqual([['main', undefined], ['where', 'editor'], ['state', 'working'], ['doing', 'editing'], ['context', 'full']])
    expect(marks({})).toEqual([['main', undefined], ['where', 'unknown'], ['state', 'unknown'], ['doing', 'unknown'], ['context', 'unknown']])
    expect(marks({ where: 'terminal', status: 'ended' })).toEqual([['main', undefined], ['where', 'terminal'], ['state', 'ended'], ['doing', 'nothing'], ['context', 'unknown']])
  })

  it('spells them in words, with the project', () => {
    const labels = (over: Partial<Session>) => streams(over).map(({ label }) => label)
    expect(labels({ where: 'terminal', turn: 'waiting', repository: 'demo/tide-api' })).toEqual(['one', 'Terminal demo/tide-api', 'Waiting for you', 'Nothing now', 'Context not known'])
    expect(labels({ cwd: '/work/harbour-web/' })).toEqual(['one', 'Not known harbour-web', 'Not known', 'Not known', 'Context not known'])
    expect(labels({ context: { peak: 31, window: 100, estimated: true } })[4]).toBe('~31% of context')
    expect(labels({ cwd: 'C:\\work\\harbour-web' })[1]).toBe('Not known harbour-web')
  })

  it('opens the session, and its context from the last one', () => {
    const last = { to: 'session', key: 'one', anchor: 'session-context' }
    expect(streams({}).map(({ link }) => link)).toEqual([...Array(4).fill({ to: 'session', key: 'one' }), last])
  })

  it('waits only while it is blocked on the person', () => {
    const waiting = (over: Partial<Session>) => groups([session('one', over)])[0].waiting
    expect(waiting({ turn: 'waiting' })).toBe(true)
    expect(waiting({ turn: 'ready' })).toBe(false)
    expect(waiting({ turn: 'waiting', status: 'ended' })).toBe(false)
    expect(waiting({ turn: 'waiting', stale: true })).toBe(false)
  })
})

describe('which parts of a session can be opened', () => {
  it('has the conversation, tools, files, subagents and skills, in that order, each with its place', () => {
    expect(parts({ threads: busy }).map(({ id, link }) => [id, link])).toEqual([
      ['main', { to: 'session', key: 'one' }],
      ['tools:tools', { to: 'session', key: 'one', anchor: 'session-tools' }],
      ['files:files', { to: 'session', key: 'one', anchor: 'session-files' }],
      ['subagent:a', { to: 'session', key: 'one', anchor: 'session-subagent-a' }],
      ['subagent:b', { to: 'session', key: 'one', anchor: 'session-subagent-b' }],
      ['skill:s', { to: 'skill', name: 's', agent: 'acme' }],
    ])
    expect(parts({ status: 'ended', threads: busy })).toHaveLength(1)
  })

  it('keeps the 5 most recent of its subagents and skills', () => {
    const threads = [
      thread('tools', 'tools'), thread('files', 'files'),
      ...Array.from({ length: 9 }, (_, i) => thread('subagent', `a${i}`, { running: false, lastAt: ago((i + 1) * 1000) })),
      ...Array.from({ length: 3 }, (_, i) => thread('skill', `s${i}`, { lastAt: ago(i * 1000 + 2500) })),
    ]
    expect(parts({ threads }).map(({ label }) => label)).toEqual(['Conversation', 'tools 3', 'files 3', 'a0', 'a1', 'a2', 's0', 's1'])
  })

  it('keeps a finished subagent for 10 minutes', () => {
    const finished = (minutes: number) => parts({ threads: [thread('subagent', 'a', { running: false, lastAt: ago(minutes * MINUTE) })] })
    expect(finished(9)).toHaveLength(2)
    expect(finished(11)).toHaveLength(1)
    expect(parts({ threads: [thread('subagent', 'a', { lastAt: ago(HOUR) })] })).toHaveLength(2)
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
  it('is fast while it works, slow while it waits, and slowest when it has ended or is stale, but never still', () => {
    const speed = (over: Partial<Session>) => {
      const speeds = new Set(streams(over).map((stream) => stream.speed))
      expect(speeds.size).toBe(1)
      return [...speeds][0]
    }
    expect(speed({ threads: busy })).toBe(1)
    expect(speed({ turn: 'waiting' })).toBe(0.25)
    expect(speed({ turn: 'ready' })).toBe(0.25)
    expect(speed({ status: 'idle' })).toBe(0.25)
    expect(speed({ status: 'unknown' })).toBe(0.1)
    expect(speed({ status: 'ended' })).toBe(0.05)
    expect(speed({ threads: busy, stale: true })).toBe(0.05)
  })

  it('is as long as the context used in the last one, and as the tools used in the one before', () => {
    const length = (over: Partial<Session>) => streams(over)[4].length
    expect(length({})).toBe(0.3)
    expect(length({ context: { peak: 0, window: 100, estimated: false } })).toBeCloseTo(0.15)
    expect(length({ context: { peak: 150, window: 100, estimated: false } })).toBe(1)
    const tools = (count?: number) => streams({ threads: [thread('tools', 't', { count })] })[3].length
    expect(tools(undefined)).toBeCloseTo(0.15)
    expect(tools(9)).toBeCloseTo(0.15 + 1 / 3)
    expect(tools(1e6)).toBe(1)
  })

  it('dims from the last minute to the edge of the window, unless something in it moved since', () => {
    const brightness = (over: Partial<Session>) => streams(over)[0].brightness
    expect(brightness({ updatedAt: ago(-HOUR) })).toBe(1)
    expect(brightness({ updatedAt: ago(MINUTE) })).toBe(1)
    expect(brightness({ status: 'idle', updatedAt: ago(24 * HOUR) })).toBeCloseTo(0.25)
    expect(brightness({ status: 'idle', updatedAt: ago(5 * HOUR), threads: [thread('tools', 't')] })).toBe(1)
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

describe('where a stream leads', () => {
  it('is the skill itself for a skill, with its session in case it has gone', () => {
    const [group] = groups([session('one', { threads: [thread('skill', 'tidy')] })])
    expect(streamLink(group, { link: { to: 'skill', agent: 'acme', name: 'tidy' } }))
      .toEqual({ skill: 'tidy', agent: 'acme', session: { key: 'one', anchor: 'session-skills' } })
  })

  it('is the session for the rest', () => {
    const [group] = groups([session('one')])
    expect(streamLink(group, group.streams[0])).toMatchObject({ key: 'one' })
  })
})

it('leaves archived sessions out of the rain', () => {
  expect(groups([session('a', { status: 'ended' }), session('b', { status: 'ended', archived: true })]).map(({ key }) => key)).toEqual(['a'])
})
