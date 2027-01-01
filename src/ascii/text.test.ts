import { expect, it } from 'vitest'
import { banner, bar, spark, column } from './text'
import { SOLIDS, renderSolid, type SolidName } from './solids'
import { SCREENS } from '../shell/screens'

it('draws bars that never overflow', () => {
  expect(bar(0.61, 8)).toBe('▮▮▮▮▮▯▯▯')
  expect(bar(-1, 4)).toBe('▯▯▯▯')
  expect(bar(NaN, 4)).toBe('▯▯▯▯')
  expect(bar(2, 4)).toBe('▮▮▮▮')
})

it('draws sparklines', () => {
  expect(spark([])).toBe('')
  expect(new Set(spark([5, 5, 5]))).toHaveProperty('size', 1)
  expect(spark([5, 5, 5])).toHaveLength(3)
  expect(spark([0, 7])).toBe('▁█')
})

it('spells every screen name and the app name in block letters', () => {
  for (const word of [...SCREENS.map(({ label }) => label), 'OPERATOR', 'OP', 'SKILLS']) {
    const lines = banner(word).split('\n')
    expect(lines, word).toHaveLength(3)
    expect(new Set(lines.map((line) => line.length)).size, word).toBe(1)
  }
  expect(() => banner('Ω')).toThrow('Ω')
})

it('renders every solid inside its box', () => {
  for (const name of Object.keys(SOLIDS) as SolidName[]) {
    const lines = renderSolid(name, 34, 16, 1).split('\n')
    expect(lines, name).toHaveLength(16)
    for (const line of lines) expect(line.length).toBe(34)
    expect(lines.join('').replaceAll(' ', '').length, name).toBeGreaterThan(40)
    // Nothing is cut off at the sides.
    for (const line of lines) expect(line[0] + line[33], name).toBe('  ')
  }
})

it('draws one column of a chart, and tells nothing from little', () => {
  expect([0, 0.01, 0.5, 1, 2].map(column).join('')).toBe('·▁▄██')
})
