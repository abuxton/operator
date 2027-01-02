import { describe, expect, it } from 'vitest'
import { nextSpot, type Spot } from './arrows'

const at = (left: number, top: number, width: number, height = 30, pane = 'main'): Spot =>
  ({ box: { left, top, right: left + width, bottom: top + height }, pane })

describe('nextSpot', () => {
  it('goes through a row and then to the next one', () => {
    const spots = [at(0, 0, 100), at(110, 0, 100), at(0, 50, 100), at(110, 50, 100)]
    expect(nextSpot(spots[0], spots, 'right')).toBe(1)
    expect(nextSpot(spots[1], spots, 'left')).toBe(0)
    expect(nextSpot(spots[1], spots, 'down')).toBe(3)
    expect(nextSpot(spots[2], spots, 'up')).toBe(0)
    expect(nextSpot(spots[3], spots, 'right')).toBe(-1)
    expect(nextSpot(spots[3], spots, 'down')).toBe(-1)
  })

  it('never passes over a row that starts elsewhere', () => {
    const spots = [at(600, 0, 50), at(0, 40, 80), at(600, 80, 50)]
    expect(nextSpot(spots[0], spots, 'down')).toBe(1)
    expect(nextSpot(spots[2], spots, 'up')).toBe(1)
  })

  it('stays in a list that has a detail beside it, and crosses over sideways', () => {
    const list = [at(0, 0, 300, 40, 'list'), at(0, 50, 300, 40, 'list')]
    const detail = [at(320, 20, 80, 20, 'detail'), at(320, 45, 80, 20, 'detail'), at(320, 300, 80, 20, 'detail')]
    const spots = [...list, ...detail]
    expect(nextSpot(list[0], spots, 'down')).toBe(1)
    expect(nextSpot(list[1], spots, 'right')).toBe(3)
    expect(nextSpot(detail[2], spots, 'left')).toBe(1)
    expect(nextSpot(detail[1], spots, 'down')).toBe(4)
  })

  it('goes on below its part of the screen when that ends', () => {
    const spots = [at(0, 0, 100, 30, 'filters'), at(0, 50, 300, 30, 'list'), at(400, 50, 100, 30, 'detail')]
    expect(nextSpot(spots[0], spots, 'down')).toBe(1)
    expect(nextSpot(spots[2], spots, 'up')).toBe(0)
  })

  it('does not leave its row sideways within the same part', () => {
    const spots = [at(0, 0, 100), at(110, 50, 100)]
    expect(nextSpot(spots[0], spots, 'right')).toBe(-1)
  })
})
