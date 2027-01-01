import { expect, it } from 'vitest'
import { waitingWords } from './waiting-words'

const sessions = [{ key: 'a', displayTitle: 'Fix login' }, { key: 'b', displayTitle: 'Add tests' }]

it('names a session that began to wait, counts several, and is quiet about those it told of', () => {
  expect(waitingWords(sessions.slice(0, 1), new Set())).toBe('Fix login is waiting for you.')
  expect(waitingWords(sessions, new Set())).toBe('2 sessions are waiting for you.')
  expect(waitingWords(sessions, new Set(['a']))).toBe('Add tests is waiting for you.')
  expect(waitingWords(sessions, new Set(['a', 'b']))).toBe('')
})
