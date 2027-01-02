import { describe, expect, it } from 'vitest'
import type { Session } from './merge'
import { EMPTY_META } from './merge'
import { filterSessions, NO_FILTER, pinnedFirst, tagsOf, type SessionFilter } from './session-filter'

const session = (key: string, over: Partial<Session> = {}): Session => ({
  key, agent: 'acme', platforms: ['acme/cli'], badges: [], folderTags: [], displayTitle: key, meta: EMPTY_META, stale: false, archived: false,
  can: { detail: true, archive: false, remove: false, reveal: false },
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  status: 'ended', kind: 'coding', promptCount: 1, toolsUsed: [], agentTypes: [], models: [], ...over,
})
const all = [
  session('a', { displayTitle: 'Fix login redirect', folderTags: ['Client'], status: 'running', repository: 'sample/web', branch: 'main' }),
  session('b', { agent: 'other', platforms: ['other/cli', 'other/desktop'], kind: 'review', cwd: '/home/dev/api', lastPrompt: 'What does f(x) * 2 do?' }),
  session('c', { meta: { ...EMPTY_META, tags: ['Urgent'] }, status: 'running', kind: 'review' }),
]
const found = (filter: Partial<SessionFilter>) => filterSessions(all, { ...NO_FILTER, ...filter }).map(({ key }) => key).join('')

describe('filterSessions', () => {
  it('keeps everything without a filter', () => expect(found({})).toBe('abc'))
  it.each<[Partial<SessionFilter>, string]>([
    [{ agent: 'other' }, 'b'],
    [{ platform: 'other/desktop' }, 'b'],
    [{ status: 'running' }, 'ac'],
    [{ kind: 'review' }, 'bc'],
    [{ kind: 'review', status: 'running' }, 'c'],
    [{ text: 'login FIX' }, 'a'],
    [{ text: 'login nothing' }, ''],
    [{ text: 'SAMPLE' }, 'a'],
    [{ text: 'dev/api' }, 'b'],
    [{ text: 'main' }, 'a'],
    [{ text: 'urgent' }, 'c'],
    [{ tags: ['urgent'] }, 'c'],
    [{ tags: ['later', 'URGENT'] }, 'c'],
    [{ tags: ['later'] }, ''],
    [{ tags: ['client'] }, 'a'],
    [{ text: 'client' }, 'a'],
    [{ tags: ['urgent'], status: 'ended' }, ''],
    [{ text: 'f(x) *' }, 'b'],
    [{ text: '.*' }, ''],
    [{ text: '  ' }, 'abc'],
    [{ text: 'fix', status: 'ended' }, ''],
  ])('%j', (filter, keys) => expect(found(filter)).toBe(keys))
})

it('shows archived sessions only when asked, and then only those', () => {
  const some = [session('a'), session('b', { archived: true }), session('c', { archived: true, kind: 'review' })]
  const keys = (filter: Partial<SessionFilter>) => filterSessions(some, { ...NO_FILTER, ...filter }).map(({ key }) => key).join('')
  expect(keys({})).toBe('a')
  expect(keys({ archived: true })).toBe('bc')
  expect(keys({ archived: true, kind: 'review' })).toBe('c')
})

it('finds those that used a skill, also under its plugin\'s name', () => {
  const used = (key: string, label: string, more = {}) => session(key, { threads: [{ id: label, kind: 'skill', label, running: false }], ...more })
  const some = [used('a', 'notes'), used('b', 'kit:notes'), used('c', 'notes', { agent: 'other' }), session('d')]
  const agent = some[0].agent
  const keys = (skill: object) => filterSessions(some, { ...NO_FILTER, skill: { agent, name: 'notes', ...skill } }).map(({ key }) => key).join('')
  expect(keys({})).toBe('a')
  expect(keys({ pluginName: 'kit' })).toBe('ab')
})

it('puts pinned sessions first, then running ones, and keeps the order otherwise', () => {
  const pinned = { meta: { ...EMPTY_META, pinned: true } }
  const list = [all[1], all[0], session('d'), all[2], session('e', pinned), session('f', { ...pinned, status: 'running' })]
  expect(pinnedFirst(list).map(({ key }) => key).join('')).toBe('feacbd')
})

it('lists the tags in use once each, the most used first', () => {
  const tagged = (key: string, tags: string[]) => session(key, { meta: { ...EMPTY_META, tags } })
  expect(tagsOf([tagged('a', ['web', 'Api']), tagged('b', ['api']), tagged('c', ['bug']), session('d', { folderTags: ['bug', 'zoo'] })])).toEqual(['Api', 'bug', 'web', 'zoo'])
})
