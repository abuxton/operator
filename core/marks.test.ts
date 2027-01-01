import { expect, it } from 'vitest'
import { doingOf, fullnessOf, stateOf } from './marks'

const thread = (running: boolean) => [{ id: 't', kind: 'tools' as const, label: 't', running }]

it('says what a session waits for only when its agent does', () => {
  expect(stateOf({ status: 'running', turn: 'waiting' })).toBe('waiting')
  expect(stateOf({ status: 'running', turn: 'working' })).toBe('working')
  expect(stateOf({ status: 'running', turn: 'ready', threads: thread(true) })).toBe('idle')
  expect(stateOf({ status: 'running', threads: thread(true) })).toBe('working')
  expect(stateOf({ status: 'running', threads: thread(false) })).toBeUndefined()
  expect(stateOf({ status: 'unknown', turn: 'waiting' })).toBeUndefined()
  // It closed, whatever its last turn was.
  expect(stateOf({ status: 'ended', turn: 'waiting' })).toBe('ended')
  expect(stateOf({ status: 'idle', turn: 'working' })).toBe('idle')
})

it('does nothing while it waits, and is never guessed', () => {
  expect(doingOf({ status: 'running', turn: 'waiting', doing: 'editing' })).toBe('nothing')
  expect(doingOf({ status: 'ended', doing: 'editing' })).toBe('nothing')
  expect(doingOf({ status: 'running', turn: 'working', doing: 'editing' })).toBe('editing')
  expect(doingOf({ status: 'running', turn: 'working' })).toBeUndefined()
})

it('fills the cup with the context', () => {
  const cup = (peak: number, window?: number) => fullnessOf({ peak, window, estimated: false })
  expect([cup(0, 100), cup(49, 100), cup(50, 100), cup(79, 100), cup(80, 100), cup(150, 100)]).toEqual(['roomy', 'roomy', 'half', 'half', 'full', 'full'])
  expect(cup(50)).toBeUndefined()
  expect(fullnessOf(undefined)).toBeUndefined()
})
