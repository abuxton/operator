import { expect, it } from 'vitest'
import { contextShare, formatAgo, formatDate, formatDay, formatSessions, formatShortDay, formatTokens, formatUSD } from './format'

it.each([[0, '0'], [999, '999'], [1234, '1.2K'], [1000, '1K'], [45_678, '46K'], [999_999, '1M'], [1_250_000, '1.3M'], [2_000_000_000, '2000M']])(
  '%d tokens is %s', (tokens, text) => expect(formatTokens(tokens)).toBe(text))

it.each([[0, '$0.00'], [0.004, '<$0.01'], [0.01, '$0.01'], [1.5, '$1.50'], [1234.5, '$1,234.50']])(
  '%d dollars is %s', (dollars, text) => expect(formatUSD(dollars)).toBe(text))

it.each([[-60, 'now'], [59, 'now'], [60, '1m ago'], [3599, '59m ago'], [7200, '2h ago'], [3 * 86_400, '3d ago'], [400 * 86_400, '400d ago']])(
  '%d seconds ago is %s', (seconds, text) => {
    const now = Date.parse('2026-06-01T00:00:00Z')
    expect(formatAgo(new Date(now - seconds * 1000).toISOString(), now)).toBe(text)
  })

it('gives the share of the context window, when its size is known', () => {
  expect(contextShare({ peak: 122, window: 200, estimated: false })).toEqual({ share: 0.61, text: '61%' })
  expect(contextShare({ peak: 122, window: 200, estimated: true })?.text).toBe('~61%')
  expect(contextShare({ peak: 122, estimated: false })).toBeNull()
  expect(contextShare(undefined)).toBeNull()
})

it('writes dates the same way everywhere', () => {
  expect(formatDay('2026-12-08')).toBe('Tuesday 8 December')
  expect(formatShortDay('2026-12-08')).toBe('8 Dec')
  expect(formatDate('2026-12-08')).toBe('8 December 2026')
  expect([0, 1, 5].map(formatSessions)).toEqual(['no sessions', '1 session', '5 sessions'])
})
