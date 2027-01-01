import { fillBetween, TITLE_HEIGHT, type Area, type Layout } from '../../core/rain-layout'
import type { StreamGroup } from '../../core/workload'
import type { Painter } from './draw'
import { behindDrop, hash, noise } from './engine'

/** How much taller than wide a character is. */
const TALL = 1.16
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
  /** The first row that may have a character. */
  top: number
}

/** How bright it is at rest, and how much a drop adds: always well below a session's own streams. */
const RESTING = 0.05
const TRAIL = 0.24
/** Without sessions it fills the area with characters of this width. */
const CELL = 20

export function fillColumns(groups: StreamGroup[], layout: Layout, { width, height }: Area, density: number): FillColumn[] {
  if (!layout.groups.length) {
    const cell = CELL / density
    const rows = rowsOf({ y: 0, height, cell }, 0)
    return fillBetween(0, width, cell).map((x, i) => ({ ...rows, key: null, agent: null, x, seed: i, top: 0 }))
  }
  const agents = new Map(groups.map(({ key, agent }) => [key, agent]))
  return layout.groups.flatMap((place) => {
    if (place.form !== 'streams') return []
    const { key, x, cell } = place
    const beside = (place.width - place.streamIds.length * cell) / 2
    // The top row is only for the letters and marks that say what the session's streams are.
    const common = { ...rowsOf(place), key, agent: agents.get(key) ?? null, top: 1 }
    const side = (name: string, from: number) => fillBetween(from, from + beside, cell).map((at, i): FillColumn =>
      ({ ...common, x: at, seed: hash(`${key} ${name} ${i}`) }))
    return [...side('left', x), ...side('right', x + place.width - beside)]
  })
}

/** Draws one column over an empty background. `drift` is how many seconds it has fallen, at the speed the person chose. */
export function drawColumn(put: Painter, column: FillColumn, glyphs: string, color: string, elapsed: number, drift: number, strength: number): void {
  const { x, y, rows, pitch, seed } = column
  const length = rows * (0.35 + noise(seed, 0) * 0.5) + 3
  const fallen = noise(seed, 1) * 200 + drift * (2 + noise(seed, 2) * 4)
  for (let row = column.top; row < rows; row++) {
    const trail = Math.max(0, 1 - behindDrop(fallen - row, length) / length)
    const turn = Math.floor(elapsed / 2600 + noise(seed, row) * 8)
    put(glyphs[Math.floor(noise(seed, row, turn) * glyphs.length)], color, x, y + row * pitch, column, (RESTING + trail * TRAIL) * strength)
  }
}
