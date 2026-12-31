import { describe, expect, it } from 'vitest'
import { createRain, isLit, markReady, phase, reshapeRain, settle, stepRain, targetAtColumn, visibleTargets, type StreamTarget } from './engine'

const activate = () => {}
const target = (id: string, weight = 1): StreamTarget => ({ id, label: id, weight, speed: 0.5, activate })
const many = (count: number) => Array.from({ length: count }, (_, i) => target(`t${i}`, i / count))
const load = (columns: number, targets: StreamTarget[], rows = 20) => createRain({ columns, rows, targets, seed: 1, mode: 'load' })
const ids = (columns: number, targets: StreamTarget[], mode: 'load' | 'strip' = 'load') => {
  const state = createRain({ columns, rows: 4, targets, seed: 1, mode })
  return Array.from({ length: columns }, (_, column) => targetAtColumn(state, column)?.id)
}

describe('which target each column links to', () => {
  it('repeats targets until every column has one', () => {
    for (const mode of ['load', 'strip'] as const) {
      const columns = ids(30, many(3), mode)
      for (const id of ['t0', 't1', 't2']) expect(columns.filter((each) => each === id)).toHaveLength(10)
    }
  })

  it('keeps each target in one block in the strip, where buttons lie over them', () => {
    expect(ids(6, many(3), 'strip')).toEqual(['t0', 't0', 't1', 't1', 't2', 't2'])
  })

  it('shows the heaviest targets when there are too many, in their own order', () => {
    expect(ids(10, many(50))).toEqual(many(50).slice(40).map(({ id }) => id))
    expect(visibleTargets(many(3), 10)).toHaveLength(3)
  })

  it('has no streams without targets', () => {
    const state = stepRain(load(10, []), 100)
    expect(state.streams).toEqual([])
    expect(targetAtColumn(state, 0)).toBeNull()
    expect(isLit(state, 0, 0)).toBe(false)
  })

  it('has nothing outside the grid', () => {
    const state = load(5, many(2))
    for (const column of [-1, 5, 0.5, NaN]) expect(targetAtColumn(state, column)).toBeNull()
  })
})

describe('loading', () => {
  it('keeps falling until the screen is ready, then resolves', () => {
    let state = stepRain(load(10, many(3)), 900)
    expect(phase(state)).toBe('falling')
    state = stepRain(state, 5000)
    expect(phase(state)).toBe('falling')
    state = markReady(state)
    expect(phase(state)).toBe('resolving')
    expect(phase(stepRain(state, 499))).toBe('resolving')
    expect(phase(stepRain(state, 500))).toBe('settled')
  })

  it('falls for 900 ms even when the screen is ready at once', () => {
    const state = markReady(load(10, many(3)))
    expect(phase(stepRain(state, 899))).toBe('falling')
    expect(phase(stepRain(state, 900))).toBe('resolving')
  })

  it('still rains when the data takes long', () => {
    const state = stepRain(load(40, many(3)), 20_000)
    const lit = Array.from({ length: 40 }, (_, column) => Array.from({ length: 20 }, (_, row) => isLit(state, column, row))).flat()
    expect(lit.filter(Boolean).length).toBeGreaterThan(200)
  })

  it('settles on request, and strips never load', () => {
    expect(phase(settle(load(10, many(3))))).toBe('settled')
    expect(phase(createRain({ columns: 3, rows: 4, targets: many(3), seed: 1, mode: 'strip' }))).toBe('settled')
  })

  it('gives the same result for the same seed and steps, however time is divided', () => {
    expect(stepRain(load(10, many(3)), 50)).toEqual(stepRain(load(10, many(3)), 50))
    let small = markReady(load(10, many(3)))
    for (let i = 0; i < 10; i++) small = stepRain(small, 100)
    const large = stepRain(markReady(load(10, many(3))), 1000)
    expect(phase(small)).toBe(phase(large))
    expect(small.travel).toBeCloseTo(large.travel)
  })
})

it('keeps its place when the window or the targets change', () => {
  const before = stepRain(markReady(load(10, many(3))), 950)
  const after = reshapeRain(before, { columns: 25, rows: 40, targets: many(5) })
  expect(after.streams).toHaveLength(25)
  expect([after.elapsed, after.travel, phase(after)]).toEqual([before.elapsed, before.travel, 'resolving'])
})
