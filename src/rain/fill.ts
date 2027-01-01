import { fillBetween, TITLE_HEIGHT, type Area, type Layout } from '../../core/rain-layout'
import type { StreamGroup } from '../../core/workload'
import type { Painter } from './draw'
import { behindDrop, hash, noise } from './engine'

/** How much taller than wide a character is. */
export const TALL = 1.16
const PAD = 4

/** The rows that fill a place from top to bottom, above its title. */
export interface Rows { y: number; rows: number; pitch: number; cellWidth: number; cellHeight: number }

export function rowsOf({ y, height, cell }: { y: number; height: number; cell: number }, title = TITLE_HEIGHT): Rows {
  const room = height - title - 2 * PAD
  const rows = Math.max(1, Math.floor(room / (cell * TALL)))
  return { y: y + PAD, rows, pitch: Math.max(cell * TALL, room / rows), cellWidth: cell, cellHeight: cell * TALL }
}

/** One column of filler: rain that means nothing, in the space that the sessions leave empty. */
export interface FillColumn extends Rows {
  /** Whose place it is in, or null without any sessions. */
  key: string | null
  agent: string | null
  x: number
  seed: number
}

/** How bright it is at rest, and how much a drop adds: always well below a session's own streams. */
const RESTING = 0.13
const TRAIL = 0.2
/** Its characters are smaller than a session's and closer together, so that it is dense and the sessions still stand out. */
const SMALLER = 0.72
/** Without sessions it fills the area with characters of this width. */
const CELL = 20

/** `density` is the streams' own. `amount` is how much filler the person wants: 0 is none, 1 is normal. */
export function fillColumns(groups: StreamGroup[], layout: Layout, { width, height }: Area, { density, amount }: { density: number; amount: number }): FillColumn[] {
  // More of it is smaller and closer together. Less of it leaves columns out, because larger characters would look like sessions.
  const size = SMALLER / Math.max(1, amount)
  const wanted = ({ seed }: FillColumn) => noise(seed, 3) < amount
  if (!layout.groups.length) {
    const cell = (CELL / density) * size
    const rows = rowsOf({ y: 0, height, cell }, 0)
    return fillBetween(0, width, cell).map((x, i) => ({ ...rows, key: null, agent: null, x, seed: i })).filter(wanted)
  }
  const agents = new Map(groups.map(({ key, agent }) => [key, agent]))
  return layout.groups.flatMap((place) => {
    if (place.form !== 'streams') return []
    const { key, x } = place
    const beside = (place.width - place.streamIds.length * place.cell) / 2
    const cell = place.cell * size
    // The top row is only for the letters and marks that say what the session's streams are.
    const head = rowsOf(place).pitch
    const common = { ...rowsOf({ y: place.y + head, height: place.height - head, cell }), key, agent: agents.get(key) ?? null }
    const side = (name: string, from: number) => fillBetween(from, from + beside, cell).map((at, i): FillColumn =>
      ({ ...common, x: at, seed: hash(`${key} ${name} ${i}`) }))
    return [...side('left', x), ...side('right', x + place.width - beside)].filter(wanted)
  })
}

/** Draws one column over an empty background. `drift` is how many seconds it has fallen, at the speed the person chose. */
export function drawColumn(put: Painter, column: FillColumn, glyphs: string, color: string, elapsed: number, drift: number, strength: number): void {
  const { x, y, rows, pitch, seed } = column
  const length = rows * (0.45 + noise(seed, 0) * 0.5) + 3
  const fallen = noise(seed, 1) * 200 + drift * (2 + noise(seed, 2) * 4)
  for (let row = 0; row < rows; row++) {
    const trail = Math.max(0, 1 - behindDrop(fallen - row, length) / length)
    const turn = Math.floor(elapsed / 2600 + noise(seed, row) * 8)
    put(glyphs[Math.floor(noise(seed, row, turn) * glyphs.length)], color, x, y + row * pitch, column, (RESTING + trail * TRAIL) * strength)
  }
}
