import { expect, it } from 'vitest'
import { rabbitAt } from './rabbit'

it.each([1, 2, 4])('stays inside %i columns, visits each of them, and goes away at the bottom', (columns) => {
  const hops = Array.from({ length: 600 }, (_, i) => rabbitAt(i / 30, columns, 20))
  const seen = hops.filter((hop) => hop !== null)
  expect(hops).toContain(null)
  for (const { column, row } of seen) {
    expect(column).toBeGreaterThanOrEqual(0)
    expect(column).toBeLessThanOrEqual(columns - 1)
    expect(row).toBeGreaterThan(-1)
    expect(row).toBeLessThanOrEqual(19)
  }
  expect(new Set(seen.filter(({ inAir }) => !inAir).map(({ column }) => column)).size).toBe(columns)
})
