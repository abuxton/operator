import { expect, it } from 'vitest'
import { parseSessionKey, sessionKey } from './session-key'

it('round-trips', () => {
  expect(sessionKey('demo', 'abc')).toBe('demo:abc')
  expect(parseSessionKey('demo:abc')).toEqual({ agent: 'demo', nativeId: 'abc' })
})

it('refuses keys that are not one agent and one safe id', () => {
  for (const key of ['abc', 'demo:', ':abc', 'demo:..', 'demo:a/b', '../x:abc', 'demo:a:b']) {
    expect(parseSessionKey(key), key).toBeNull()
  }
})
