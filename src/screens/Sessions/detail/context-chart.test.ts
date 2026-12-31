import { expect, it } from 'vitest'
import { contextChart } from './context-chart'

const point = (minute: number, tokens: number) => ({ timestamp: `2026-01-01T00:${String(minute).padStart(2, '0')}:00.000Z`, tokens })

it('draws the share of the window in use', () => {
  expect(contextChart([point(0, 0), point(1, 50), point(2, 100)], [], 100, 10)).toEqual({ line: '▁▅█', marks: '   ' })
})

it('keeps the peak of each step when there are more points than columns', () => {
  expect(contextChart([point(0, 0), point(1, 100), point(2, 0), point(3, 0)], [], 100, 2).line).toBe('█▁')
})

it('marks where the conversation was compacted', () => {
  const history = [point(0, 10), point(2, 90), point(4, 20), point(6, 30)]
  expect(contextChart(history, [{ timestamp: point(3, 0).timestamp }], 100, 10).marks).toBe('  ▲ ')
  // After the last point, and with no time at all.
  expect(contextChart(history, [{ timestamp: point(9, 0).timestamp }, { timestamp: '' }], 100, 10).marks).toBe('   ▲')
})

it('is empty without a history', () => expect(contextChart([], [{ timestamp: '' }], 100, 10)).toEqual({ line: '', marks: '' }))
