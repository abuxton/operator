import { expect, it } from 'vitest'
import { isNewer } from './version'

it.each([
  ['0.2.0', '0.1.0', true],
  ['v0.2.0', '0.1.0', true],
  ['0.10.0', '0.9.0', true],
  ['1.0.0', '1.0.0-rc.1', true],
  ['1.0.0-rc.10', '1.0.0-rc.2', true],
  ['1.0.0-rc.1', '1.0.0-rc', true],
  ['1.0.0-rc', '1.0.0-1', true],
  ['1.0.0-rc.1', '1.0.0', false],
  ['0.1.0', '0.1.0', false],
  ['0.1.0+build.2', '0.1.0', false],
  ['0.1.0', '0.2.0', false],
  ['nightly', '0.1.0', false],
  ['1.2', '0.1.0', false],
  ['1.0.0', 'junk', false],
])('%s after %s: %s', (candidate, current, expected) => {
  expect(isNewer(candidate, current)).toBe(expected)
})
