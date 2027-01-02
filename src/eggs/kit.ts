// The kit drop as pure data. KitDrop.tsx puts it on screen.
import { noise } from '../rain/engine'

export interface Piece { rows: string[]; width: number }
/** A piece where it comes to rest. `column` and `row` are its top left corner. */
export interface Placed { piece: Piece; column: number; row: number }

/** When the last piece has landed, when the pile starts to break up, and when all of it has gone. */
export const DROP_MS = 5400
export const BREAK_MS = 7000
export const END_MS = 8600
/** How long one piece comes at you, and then falls. */
export const RUSH_MS = 1100
export const FALL_MS = 450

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

/** When a piece sets off, from far behind the middle of the window, and when it lies in its place. */
export function timesOf(pile: Placed[], index: number): { start: number; end: number } {
  const start = pile.length > 1 ? (index / (pile.length - 1)) * (DROP_MS - RUSH_MS - FALL_MS) : 0
  return { start, end: start + RUSH_MS + FALL_MS }
}

/** Where the middle of a piece is, in columns and rows, and how large it looks. `way` goes from 0 to 1 in each stage. */
export interface Flight { stage: 'rush' | 'fall' | 'rest'; way: number; x: number; y: number; scale: number }

/** How far away a piece sets off, when 1 is where it stops and starts to fall. */
const FAR = 14
/** How large it looks there, closer than the pile. */
const NEAR = 1.7

/** A piece comes straight at you out of the middle, as things do in space, and falls once it is close. Null before it sets off. */
export function flight(pile: Placed[], index: number, time: number, columns: number, rows: number): Flight | null {
  const { piece, column, row } = pile[index]
  const since = time - timesOf(pile, index).start
  if (since <= 0) return null
  const [x, y] = [column + piece.width / 2, row + piece.rows.length / 2]
  // Always above its place, so that it can only fall.
  const top = y * 0.4 - 3
  if (since <= RUSH_MS) {
    const way = since / RUSH_MS
    const near = 1 / (FAR - (FAR - 1) * way)
    return { stage: 'rush', way, x: columns / 2 + (x - columns / 2) * near, y: rows / 2 + (top - rows / 2) * near, scale: NEAR * near }
  }
  const way = Math.min(1, (since - RUSH_MS) / FALL_MS)
  return { stage: way < 1 ? 'fall' : 'rest', way, x, y: top + (y - top) * way * way, scale: NEAR + (1 - NEAR) * way }
}
