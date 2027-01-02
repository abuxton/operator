import { globSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { DROP_MS, END_MS, flown, readPiece, stack, type Piece } from './kit'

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

it('all have landed before the pile breaks up, each after those below it', () => {
  const pile = stack(pieces, 128, 54, 3)
  for (const [i, item] of pile.entries()) {
    expect(flown(pile, i, 0)).toBe(0)
    expect(flown(pile, i, DROP_MS)).toBe(1)
    for (const [j, other] of pile.entries()) if (other.row > item.row + item.piece.rows.length && other.column === item.column) expect(j).toBeLessThan(i)
  }
  expect(END_MS).toBeLessThanOrEqual(6500)
})
