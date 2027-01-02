// Full-page rain as data: what falls on the home screen until somebody looks at the sessions.
import type { Area } from '../../core/rain-layout'
import type { StreamGroup } from '../../core/workload'
import { HEAD, type Grid, type Painter } from './draw'
import { behindDrop, hash, noise, visibleTargets } from './engine'

export interface FullColumn {
  /** The session that it belongs to, or null without any. */
  key: string | null
  agent: string | null
  x: number
  seed: number
  /** Rows per second. */
  velocity: number
  /** Of a trail, in rows. */
  length: number
  brightness: number
}

export interface FullGrid extends Grid { rows: number; columns: FullColumn[] }

/** As the loading rain has them, so that it goes on into this. */
const CELL = { width: 15, height: 18 }

/** Columns from edge to edge, one for each of the sessions' streams and then again, as in the loading rain. Each has its agent's colour. */
export function fullColumns(groups: StreamGroup[], { width, height }: Area, density: number): FullGrid {
  const count = Math.max(1, Math.ceil((width * density) / CELL.width))
  const rows = Math.ceil(height / CELL.height)
  const cellWidth = width / count
  // With more streams than columns the brightest stay, and before them those of a session that waits, or its rabbit would have nowhere to hop.
  const streams = visibleTargets(groups.flatMap(({ key, agent, waiting, streams }) =>
    streams.map(({ speed, brightness }) => ({ key, agent, speed, brightness, weight: brightness + (waiting ? 1 : 0) }))), count)
  const columns = Array.from({ length: count }, (_, column): FullColumn => {
    const { key, agent, speed, brightness } = streams[column % streams.length] ?? { key: null, agent: null, speed: 0.5, brightness: 0.6 }
    return {
      key, agent, x: column * cellWidth, seed: column,
      velocity: 4 + speed * 6 + noise(column, 1) * 4, length: rows * (0.35 + noise(column, 2) * 0.5), brightness: 0.4 + 0.6 * brightness,
    }
  })
  return { columns, rows, cellWidth, cellHeight: CELL.height }
}

/** One place where a session's columns stand side by side, for its rabbit to hop through. Null for a session that has none. */
export function patchOf({ columns }: FullGrid, key: string): { from: number; count: number } | null {
  const starts = columns.flatMap((column, i) => (column.key === key && columns[i - 1]?.key !== key ? [i] : []))
  if (!starts.length) return null
  const from = starts[Math.floor(noise(hash(key), 1) * starts.length)]
  const end = columns.findIndex((column, i) => i > from && column.key !== key)
  return { from, count: (end < 0 ? columns.length : end) - from }
}

/**
 * Moves every column on, and gives those to draw: the ones whose drop has come to another row. The others look as they did,
 * which is what makes a whole page of rain cheap. `fallen` keeps the rows that each has fallen.
 */
export function fallFull(columns: FullColumn[], fallen: number[], dtMs: number, speed: number): number[] {
  return columns.flatMap(({ seed, velocity }, i) => {
    const before = fallen[i] as number | undefined
    fallen[i] = (before ?? noise(seed, 0) * 200) + (velocity * speed * dtMs) / 1000
    return before === undefined || Math.floor(before) !== Math.floor(fallen[i]) ? [i] : []
  })
}

/** Draws one column over an empty background. */
export function drawFull(put: Painter, { x, seed, length, brightness }: FullColumn, grid: FullGrid, glyphs: string, color: string, fallen: number, elapsed: number): void {
  for (let row = 0; row < grid.rows; row++) {
    const behind = behindDrop(Math.floor(fallen) - row, length)
    if (behind >= length) continue
    // Each character changes every few seconds, at its own moment.
    const turn = Math.floor(elapsed / 1400 + noise(seed, row, 4) * 8)
    const glyph = glyphs[Math.floor(noise(seed, row, turn) * glyphs.length)]
    put(glyph, behind < 1 && brightness > 0.45 ? HEAD : color, x, row * grid.cellHeight, grid, (1 - behind / length) * 0.92 * brightness)
  }
}
