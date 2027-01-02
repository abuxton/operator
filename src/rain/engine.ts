// The rain as pure data: no canvas, no clock, no randomness beyond the seed. draw.ts puts it on screen.

/** Something on screen that streams link to. */
export interface StreamTarget {
  id: string
  /** Shown on hover and read by screen readers. */
  label: string
  /** 0 to 1: brightness and length. */
  weight: number
  /** 0 to 1. */
  speed: number
  /** Default: the palette's rain colour. */
  accent?: string
  /** Default: katakana and digits. */
  glyphs?: string
  /** Opens it, or scrolls to it and focuses it. */
  activate(): void
}

/** `load` covers a screen once and resolves, `strip` drifts along its top. The home screen's rain is in live.ts. */
export type RainMode = 'load' | 'strip'
export type Phase = 'falling' | 'resolving' | 'settled'

interface Shape { columns: number; rows: number; targets: StreamTarget[] }

export interface Stream {
  target: StreamTarget
  /** Where the head starts, in rows. Above the top while negative. */
  start: number
  /** Rows per second. */
  velocity: number
  /** Trail length in rows. */
  length: number
  brightness: number
  /** 0 to 1: how much later than the others this column resolves. */
  delay: number
}

export interface RainState extends Shape {
  seed: number
  mode: RainMode
  streams: Stream[]
  /** Milliseconds since it began. */
  elapsed: number
  /** Seconds of falling, which run faster or slower with the speed setting. */
  travel: number
  readyAt: number | null
  settled: boolean
}

export const FALL_MS = 900
export const RESOLVE_MS = 500

/** Brightness of a resting character between drops, so a column never looks empty. */
export const RESTING: Record<RainMode, number> = { load: 0, strip: 0.16 }

/** A repeatable number from 0 to 1 for these inputs. */
export function noise(...values: number[]): number {
  let hash = 0x811c9dc5
  for (const value of values) {
    hash = Math.imul(hash ^ value, 0x01000193)
    hash ^= hash >>> 15
  }
  hash = Math.imul(hash, 0x2c1b3c6d)
  hash ^= hash >>> 12
  hash = Math.imul(hash, 0x297a2d39)
  return ((hash ^ (hash >>> 15)) >>> 0) / 2 ** 32
}

/** A number for a text, always the same one. */
export const hash = (text: string): number => [...text].reduce((sum, char) => (Math.imul(sum, 31) + char.charCodeAt(0)) | 0, 7)

/** The targets that get a stream: all of them, or the heaviest when there are more than columns. */
export function visibleTargets<T extends { weight: number }>(targets: T[], columns: number): T[] {
  if (targets.length <= columns) return targets
  const kept = new Set([...targets].sort((a, b) => b.weight - a.weight).slice(0, columns))
  return targets.filter((target) => kept.has(target))
}

function buildStreams({ columns, rows, targets, seed, mode }: Shape & { seed: number; mode: RainMode }): Stream[] {
  const shown = visibleTargets(targets, columns)
  if (!shown.length) return []
  return Array.from({ length: columns }, (_, column) => {
    // One button lies over each target's streams, so its columns stay together. A load has no buttons and mixes them.
    const target = shown[mode === 'load' ? column % shown.length : Math.floor((column * shown.length) / columns)]
    const vary = (what: number) => noise(seed, column, what)
    const stream = { target, delay: vary(3), brightness: 0.4 + 0.6 * target.weight }
    if (mode === 'load') {
      return { ...stream, start: -vary(0) * rows * 0.55, velocity: rows * (1.15 + vary(1) * 0.5), length: rows * (0.5 + vary(2) * 0.4) }
    }
    return { ...stream, start: vary(0) * rows * 2, velocity: 2 + vary(1) * 2.5, length: rows * 0.9, brightness: stream.brightness * 0.75 }
  })
}

export function createRain(options: Shape & { seed: number; mode: RainMode }): RainState {
  return { ...options, streams: buildStreams(options), elapsed: 0, travel: 0, readyAt: null, settled: options.mode !== 'load' }
}

/** Fits the rain to a new size or new targets without starting it again. */
export const reshapeRain = (state: RainState, shape: Shape): RainState =>
  ({ ...state, ...shape, streams: buildStreams({ ...state, ...shape }) })

export const stepRain = (state: RainState, dtMs: number, speed = 1): RainState =>
  ({ ...state, elapsed: state.elapsed + dtMs, travel: state.travel + (dtMs / 1000) * speed })

/** The screen underneath has something to show, so the fall may end. */
export const markReady = (state: RainState): RainState => (state.readyAt === null ? { ...state, readyAt: state.elapsed } : state)

/** Skips to the end. */
export const settle = (state: RainState): RainState => ({ ...state, settled: true })

/** Milliseconds since it began to resolve; negative while it falls. */
export const resolvingFor = ({ readyAt, elapsed }: RainState): number =>
  readyAt === null ? -Infinity : elapsed - Math.max(FALL_MS, readyAt)

export function phase(state: RainState): Phase {
  if (state.settled) return 'settled'
  const since = resolvingFor(state)
  return since < 0 ? 'falling' : since < RESOLVE_MS ? 'resolving' : 'settled'
}

export const targetAtColumn = (state: RainState, column: number): StreamTarget | null => state.streams[column]?.target ?? null

/** Rows between the drop's head and this row: 0 at the head, growing up the trail. Null where no drop has been. */
export function behindHead(state: RainState, stream: Stream, row: number): number | null {
  const distance = stream.start + stream.velocity * state.travel - row
  return distance < 0 && state.mode === 'load' ? null : behindDrop(distance, stream.length)
}

/** The same for a stream of drops, each following the last after a gap of about a quarter of its trail. */
export function behindDrop(distance: number, length: number): number {
  const cycle = length * 1.25 + 3
  return ((distance % cycle) + cycle) % cycle
}

/** Whether a drop's trail is over this cell, rather than the gap between two. */
export function isLit(state: RainState, column: number, row: number): boolean {
  const stream = state.streams[column]
  if (!stream) return false
  const behind = behindHead(state, stream, row)
  return behind !== null && behind < stream.length
}
