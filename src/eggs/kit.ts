// The kit drop as pure data. KitDrop.tsx puts it on screen.
import { noise } from '../rain/engine'

export interface Piece { rows: string[]; width: number }
/** A piece where it comes to rest. `column` and `row` are its top left corner. */
export interface Placed { piece: Piece; column: number; row: number }

/** When the last piece has landed, when the pile starts to break up, and when all of it has gone. */
export const DROP_MS = 3900
export const BREAK_MS = 4500
export const END_MS = 6100
const FLIGHT_MS = 480

export const readPiece = (art: string): Piece => {
  const rows = art.replace(/\s+$/, '').split('\n')
  return { rows, width: Math.max(...rows.map((row) => row.length)) }
}

/** Piles pieces up from the bottom until they reach the top everywhere that one fits. In the order they land. */
export function stack(pieces: Piece[], columns: number, rows: number, seed: number): Placed[] {
  const narrow = Math.min(...pieces.map(({ width }) => width))
  /** How high the pile is in each column, as the row of its top. */
  const top = new Array<number>(columns).fill(rows)
  const placed: Placed[] = []
  let last: Piece | undefined
  for (let n = 0; columns >= narrow && n < 2000; n++) {
    const choice = pieces.filter((piece) => piece.width <= columns && (piece !== last || pieces.length === 1))
    const piece = choice[Math.floor(noise(seed, n) * choice.length)]
    const spots = Array.from({ length: columns - piece.width + 1 }, (_, column) => ({ column, base: Math.min(...top.slice(column, column + piece.width)) }))
    const lowest = Math.max(...spots.map(({ base }) => base))
    if (lowest <= 0) break
    const best = spots.filter(({ base }) => base === lowest)
    const { column } = best[Math.floor(noise(seed, n, 1) * best.length)]
    const row = lowest - piece.rows.length
    top.fill(row, column, column + piece.width)
    placed.push({ piece, column, row })
    last = piece
  }
  return placed
}

/** How far a piece has fallen at a time, from 0 above the window to 1 at rest. */
export function flown(pile: Placed[], index: number, time: number): number {
  const start = pile.length > 1 ? (index / (pile.length - 1)) * (DROP_MS - FLIGHT_MS) : 0
  const share = Math.max(0, Math.min(1, (time - start) / FLIGHT_MS))
  return share * share
}
