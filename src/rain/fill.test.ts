import { expect, it } from 'vitest'
import { EMPTY_LAYOUT, layoutDownpour, layoutMonitors } from '../../core/rain-layout'
import type { StreamGroup } from '../../core/workload'
import { fillColumns } from './fill'

const area = { width: 2300, height: 1200 }
const groups = (count: number): StreamGroup[] => Array.from({ length: count }, (_, i) => ({
  key: `s${i}`, agent: 'acme', status: i % 2 ? 'idle' : 'running', stale: false, activeAt: i, waiting: false, parts: [],
  streams: ['main', 'tools', 'files'].map((id) => ({ id, kind: id as 'main', label: id, speed: 1, length: 0.5, brightness: 1, link: { to: 'session', key: `s${i}` } })),
}))

it.each([['downpour', layoutDownpour], ['monitors', layoutMonitors]] as const)('fills both sides of every session in %s, but never its streams or the top row', (_, arrange) => {
  for (const count of [1, 2, 8]) {
    const sessions = groups(count)
    const layout = arrange(sessions, area, 1)
    const columns = fillColumns(sessions, layout, area, { density: 1, amount: 1 })
    for (const { key, x, y, width, cell: wide, streamIds } of layout.groups) {
      const cell = columns.find((column) => column.key === key)?.cellWidth ?? wide
      const mine = columns.filter((column) => column.key === key).map((column) => column.x)
      const [from, to] = [x + (width - streamIds.length * wide) / 2, x + (width + streamIds.length * wide) / 2]
      expect(columns.every((column) => column.key !== key || column.y >= y + wide)).toBe(true)
      const edges = [x, ...mine.filter((at) => at < from).map((at) => at + cell / 2), from, to, ...mine.filter((at) => at >= to - cell / 2).map((at) => at + cell / 2), x + width]
      expect(mine.some((at) => at + cell > from + cell / 2 && at < to - cell / 2)).toBe(false)
      edges.slice(1).forEach((edge, i) => { if (edge !== to) expect(edge - edges[i]).toBeLessThan(cell * 1.5) })
    }
  }
})

it('fills everything when there is no session', () => {
  const columns = fillColumns([], EMPTY_LAYOUT, area, { density: 1, amount: 1 })
  expect(columns[0].x).toBeLessThan(10)
  expect(columns.at(-1)!.x).toBeGreaterThan(area.width - 30)
  expect(columns[0].y).toBeLessThan(10)
})

it('has as much filler as the person wants, down to none', () => {
  const sessions = groups(4)
  const layout = layoutMonitors(sessions, area, 1)
  const characters = (amount: number) => fillColumns(sessions, layout, area, { density: 1, amount }).reduce((sum, { rows }) => sum + rows, 0)
  expect(characters(0)).toBe(0)
  const more = [0.25, 0.5, 1, 1.25, 1.5].map(characters)
  expect(more[0]).toBeGreaterThan(0)
  expect(more).toEqual([...new Set(more)].sort((a, b) => a - b))
  expect(more[4]).toBeGreaterThan(more[2] * 1.5)
})
