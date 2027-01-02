import { expect, it } from 'vitest'
import type { StreamGroup } from '../../core/workload'
import { createRain } from './engine'
import { fallFull, fullColumns, patchOf } from './full'

const area = { width: 1700, height: 1050 }
const groups = (count: number): StreamGroup[] => Array.from({ length: count }, (_, i) => ({
  key: `s${i}`, agent: i % 2 ? 'acme' : 'other', status: i % 2 ? 'idle' : 'running', stale: false, activeAt: i, waiting: false, parts: [],
  streams: [{ id: 'main', kind: 'main', label: 'x', speed: i % 2 ? 0.1 : 1, length: 0.5, brightness: i % 2 ? 0.3 : 1, link: { to: 'session', key: `s${i}` } }],
}))

it('rains over the whole page, with or without sessions', () => {
  for (const count of [0, 1, 12]) {
    const { columns, rows, cellWidth, cellHeight } = fullColumns(groups(count), area, 1)
    expect(columns[0].x).toBe(0)
    expect(columns.at(-1)!.x + cellWidth).toBeCloseTo(area.width)
    expect(rows * cellHeight).toBeGreaterThanOrEqual(area.height)
  }
})

it('goes on where the loading rain had each agent', () => {
  const sessions = groups(12)
  const { columns, rows } = fullColumns(sessions, area, 1)
  const targets = sessions.map(({ key }) => ({ id: key, label: key, weight: 1, speed: 1, activate: () => {} }))
  const load = createRain({ columns: columns.length, rows, targets, seed: 1, mode: 'load' })
  expect(columns.map(({ key }) => key)).toEqual(load.streams.map(({ target }) => target.id))
})

it('has a place for the rabbit of each session, in columns of its own', () => {
  const sessions = groups(12).map((group) => ({ ...group, streams: ['main', 'state', 'doing'].map((id) => ({ ...group.streams[0], id })) }))
  const grid = fullColumns(sessions, area, 1)
  for (const { key } of sessions) {
    const { from, count } = patchOf(grid, key)!
    expect(grid.columns.slice(from, from + count).every((column) => column.key === key)).toBe(true)
    expect(count).toBeGreaterThan(0)
    expect(count).toBeLessThanOrEqual(3)
  }
  expect(patchOf(grid, 'gone')).toBeNull()
})

it('falls faster and brighter where a session works', () => {
  const { columns } = fullColumns(groups(12), area, 1)
  const most = (agent: string, field: 'velocity' | 'brightness') => Math.max(...columns.filter((column) => column.agent === agent).map((column) => column[field]))
  expect(most('acme', 'velocity')).toBeLessThan(most('other', 'velocity'))
  expect(most('acme', 'brightness')).toBeLessThan(most('other', 'brightness'))
})

it('draws a column again only when its drop has come to another row', () => {
  const { columns } = fullColumns(groups(12), area, 1)
  const fallen: number[] = []
  expect(fallFull(columns, fallen, 0, 1)).toHaveLength(columns.length)
  expect(fallFull(columns, fallen, 0, 1)).toHaveLength(0)
  let drawn = 0
  for (let frame = 0; frame < 30; frame++) drawn += fallFull(columns, fallen, 1000 / 30, 1).length
  expect(drawn).toBeGreaterThan(columns.length)
  expect(drawn / 30).toBeLessThan(columns.length / 2)
})
