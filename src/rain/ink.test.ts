import { expect, it } from 'vitest'
import { inkOf } from './ink'

const TILE = { width: 8, height: 6 }
/** Two tiles side by side, with these pixels set to an opacity. */
function picture(...dots: [x: number, y: number, alpha: number][]) {
  const pixels = { width: 16, data: new Uint8ClampedArray(16 * 6 * 4) }
  for (const [x, y, alpha] of dots) pixels.data[(y * 16 + x) * 4 + 3] = alpha
  return pixels
}

it('finds the part of each tile that isn’t empty, with a pixel to spare', () => {
  const ink = inkOf(picture([3, 2, 255], [4, 3, 1], [11, 2, 9]), TILE, 2, 2)
  expect([...ink]).toEqual([2, 1, 4, 4, 2, 1, 3, 3])
})

it('stays inside the tile', () => {
  expect([...inkOf(picture([0, 0, 255], [7, 5, 255]), TILE, 1, 2)]).toEqual([0, 0, 8, 6])
})

it('gives a tile with nothing in it no size', () => {
  expect([...inkOf(picture([9, 1, 255]), TILE, 2, 2)].slice(0, 4)).toEqual([0, 0, 0, 0])
})

it('goes on with the next line of tiles', () => {
  const pixels = { width: 8, data: new Uint8ClampedArray(8 * 12 * 4) }
  pixels.data[(8 * 8 + 4) * 4 + 3] = 50
  expect([...inkOf(pixels, TILE, 2, 1)].slice(4)).toEqual([3, 1, 3, 3])
})
