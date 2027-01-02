import { expect, it } from 'vitest'
import type { Session } from './merge'
import { pickRabbitSession, visitWords } from './rabbit'

const NOW = Date.parse('2027-01-02T12:00:00Z')
const MINUTE = 60_000
const session = (key: string, { ago = 0, ...over }: Partial<Session> & { ago?: number } = {}): Session => ({
  key, agent: 'demo', platforms: ['demo'], badges: [], folderTags: [], displayTitle: key, meta: { tags: [], notes: '', pinned: false }, stale: false, archived: false,
  can: { detail: true, archive: false, remove: false, reveal: false }, status: 'running', turn: 'working',
  createdAt: new Date(NOW - 300 * MINUTE).toISOString(), updatedAt: new Date(NOW - ago * MINUTE).toISOString(), ...over,
} as Session)
const done = (key: string, ago: number, over: Partial<Session> = {}) => session(key, { turn: 'ready', ago, ...over })
const filled = (key: string, peak: number, over: Partial<Session> = {}) => session(key, { context: { peak, window: 100 } as Session['context'], ...over })
const pick = (sessions: Session[], { opened = {}, visited = [] }: { opened?: Record<string, number>; visited?: string[] } = {}) =>
  pickRabbitSession(sessions, { opened: new Map(Object.entries(opened)), visited: new Set(visited), now: NOW })

it('stays away when nothing is worth a look', () => {
  expect(pick([])).toBeNull()
  expect(pick([session('at work'), filled('half full', 50), done('only just done', 9), done('done long ago', 25 * 60)])).toBeNull()
})

it('goes to an open session that finished its turn a while ago, the latest first', () => {
  expect(pick([done('older', 40), done('newer', 12)])).toEqual({ key: 'newer', why: 'done', since: NOW - 12 * MINUTE })
})

it('does not go to a session that was closed, which the person did', () => {
  expect(pick([session('closed', { status: 'ended', turn: undefined, ago: 20 }), session('left', { status: 'idle', turn: undefined, ago: 11 })])).toBeNull()
})

it('goes to one that is nearly out of context only after those that are done', () => {
  const nearlyFull = filled('nearly full', 95)
  expect(pick([nearlyFull, done('done', 12)])?.key).toBe('done')
  expect(pick([nearlyFull])).toEqual({ key: 'nearly full', why: 'full', used: '95%' })
  expect(pick([filled('ended', 95, { status: 'ended' })])).toBeNull()
})

it('leaves out what was opened since, but not what was opened before it was done', () => {
  expect(pick([done('seen', 12)], { opened: { seen: NOW - 5 * MINUTE } })).toBeNull()
  expect(pick([done('went on', 12)], { opened: { 'went on': NOW - 30 * MINUTE } })?.key).toBe('went on')
  expect(pick([filled('full', 95)], { opened: { full: NOW - 30 * MINUTE } })).toBeNull()
})

it('never goes twice, nor to a session with a rabbit of its own, nor to one that may be out of date', () => {
  expect(pick([done('again', 12)], { visited: ['again'] })).toBeNull()
  expect(pick([filled('blocked', 95, { turn: 'waiting' }), done('stale', 12, { stale: true })])).toBeNull()
})

it('says why it came', () => {
  expect(visitWords({ key: 'a', why: 'done', since: NOW - 12.4 * MINUTE }, NOW)).toBe('DONE 12 MIN AGO')
  expect(visitWords({ key: 'a', why: 'done', since: NOW - 150 * MINUTE }, NOW)).toBe('DONE 2 H AGO')
  expect(visitWords({ key: 'a', why: 'full', used: '~96%' }, NOW)).toBe('~96% OF CONTEXT USED')
})
