import { globSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { DROP_MS, END_MS, FALL_MS, flight, readPiece, RUSH_MS, stack, timesOf, type Piece } from './kit'

const files = globSync('src/ascii/art/kit-*.txt')
const pieces = files.map((file) => readPiece(readFileSync(file, 'utf8')))

describe('the kit', () => {
  it('has at least eight pieces of at most 24 by 8', () => {
    expect(files.length).toBeGreaterThanOrEqual(8)
    for (const [i, { width, rows }] of pieces.entries()) expect([path.basename(files[i]), width <= 24, rows.length <= 8]).toEqual([path.basename(files[i]), true, true])
  })
})

describe('stack', () => {
  const overlap = (a: { piece: Piece; column: number; row: number }, b: typeof a) =>
    a.column < b.column + b.piece.width && b.column < a.column + a.piece.width && a.row < b.row + b.piece.rows.length && b.row < a.row + a.piece.rows.length

  it.each([[128, 54], [60, 30], [30, 12]])('fills %i by %i to the top, and nothing lies in anything else', (columns, rows) => {
    const pile = stack(pieces, columns, rows, 3)
    expect(Math.min(...pile.map(({ row }) => row))).toBeLessThanOrEqual(0)
    for (const item of pile) {
      expect(item.column >= 0 && item.column + item.piece.width <= columns && item.row + item.piece.rows.length <= rows).toBe(true)
      expect(pile.some((other) => other !== item && overlap(item, other))).toBe(false)
    }
    const covered = pile.reduce((sum, { piece }) => sum + piece.width * piece.rows.length, 0)
    expect(covered / (columns * rows)).toBeGreaterThan(0.6)
  })
  it('is empty where no piece fits', () => expect(stack(pieces, 3, 3, 1)).toEqual([]))
})

describe('flight', () => {
  const [columns, rows] = [128, 54]
  const pile = stack(pieces, columns, rows, 3)
  const at = (index: number, time: number) => flight(pile, index, time, columns, rows)
  const fromMiddle = ({ x, y }: { x: number; y: number }) => Math.hypot(x - columns / 2, y - rows / 2)

  it('rushes out from the middle, larger and larger, and then falls to its place', () => {
    const index = pile.findIndex(({ column }) => column < 10)
    const { start } = timesOf(pile, index)
    expect(at(index, start)).toBeNull()
    const rush = [0.05, 0.4, 0.8, 1].map((share) => at(index, start + share * RUSH_MS)!)
    expect(rush[0].scale).toBeLessThan(0.3)
    expect(fromMiddle(rush[0])).toBeLessThan(columns / 8)
    for (let n = 1; n < rush.length; n++) {
      expect(rush[n].scale).toBeGreaterThan(rush[n - 1].scale)
      expect(fromMiddle(rush[n])).toBeGreaterThan(fromMiddle(rush[n - 1]))
    }
    expect(rush[3].scale).toBeGreaterThan(1)
    const { column, row, piece } = pile[index]
    const falling = at(index, start + RUSH_MS + 100)!
    expect(falling.y).toBeGreaterThan(rush[3].y)
    expect(at(index, start + RUSH_MS + FALL_MS)).toMatchObject({ x: column + piece.width / 2, y: row + piece.rows.length / 2, scale: 1, stage: 'rest' })
  })

  it('has every piece in its place before the pile breaks up, each after those below it', () => {
    for (const [i, item] of pile.entries()) {
      expect(at(i, DROP_MS)?.stage).toBe('rest')
      for (const [j, other] of pile.entries()) if (other.row > item.row + item.piece.rows.length && other.column === item.column) expect(j).toBeLessThan(i)
    }
    expect(END_MS).toBeLessThanOrEqual(9000)
  })
})
