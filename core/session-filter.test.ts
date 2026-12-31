import { describe, expect, it } from 'vitest'
import type { Session } from './merge'
import { EMPTY_META } from './merge'
import { filterSessions, NO_FILTER, runningFirst, type SessionFilter } from './session-filter'

const session = (key: string, over: Partial<Session> = {}): Session => ({
  key, agent: 'acme', platforms: ['acme/cli'], badges: [], displayTitle: key, meta: EMPTY_META, stale: false,
  can: { detail: true, archive: false, remove: false, reveal: false },
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  status: 'ended', kind: 'coding', promptCount: 1, toolsUsed: [], agentTypes: [], models: [], ...over,
})
const all = [
  session('a', { displayTitle: 'Fix login redirect', status: 'running', repository: 'sample/web', branch: 'main' }),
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
    [{ text: 'f(x) *' }, 'b'],
    [{ text: '.*' }, ''],
    [{ text: '  ' }, 'abc'],
    [{ text: 'fix', status: 'ended' }, ''],
  ])('%j', (filter, keys) => expect(found(filter)).toBe(keys))
})

it('puts running sessions first and keeps the order otherwise', () => {
  expect(runningFirst([all[1], all[0], session('d'), all[2]]).map(({ key }) => key).join('')).toBe('acbd')
})
