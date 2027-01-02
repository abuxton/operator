import { expect, it } from 'vitest'
import { MOST_PIXELS, sheetsFor } from './draw'

it('keeps every picture of characters small enough to be drawn fast, however many agents there are', () => {
  for (const colors of [1, 4, 5, 40]) {
    const sheets = sheetsFor(colors)
    for (const { width, height } of sheets) expect(width * height).toBeLessThanOrEqual(MOST_PIXELS)
  }
})

it('has room for every colour', () => {
  const [{ height: one }] = sheetsFor(1)
  for (const colors of [4, 5, 40]) expect(sheetsFor(colors).reduce((sum, { height }) => sum + height, 0)).toBe(one * colors)
})
