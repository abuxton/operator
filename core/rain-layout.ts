import type { StreamGroup, WorkloadStream } from './workload'

export const RAIN_LAYOUTS = ['downpour', 'monitors'] as const
export type RainLayout = (typeof RAIN_LAYOUTS)[number]
/** What the home screen shows, from the top: rain over the whole page, and then the sessions in a layout. Escape goes back up. */
export const RAIN_VIEWS = ['full', ...RAIN_LAYOUTS] as const
export type RainView = (typeof RAIN_VIEWS)[number]

export interface Area { width: number; height: number }

/** Where one session is. Its streams stand side by side in the middle of it, above its title. */
export interface Placed {
  key: string
  x: number
  y: number
  width: number
  height: number
  /** Width of one stream. */
  cell: number
  frame: boolean
  /** `title` is a bar with only the session's title. */
  form: 'streams' | 'title'
  streamIds: string[]
  /** Below 1 while it comes or goes. */
  opacity: number
}

export interface Layout { groups: Placed[]; hiddenSessions: number }

export const EMPTY_LAYOUT: Layout = { groups: [], hiddenSessions: 0 }

/** Room for a session's title, at the bottom of its place. */
export const TITLE_HEIGHT = 24

const CELL = { min: 10, max: 26 }
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

// Downpour: every session side by side, floor to ceiling, in as few bands as stay readable.

const BAND_HEIGHT = 130
const LEAST_HEIGHT = 60
/** The order in which streams give way when there are too few columns. */
const GIVE_WAY: WorkloadStream['kind'][] = ['where', 'context', 'doing', 'state']

/** Splits these sizes, in order, into rows of at most `most`. */
function pack(sizes: number[], most: number): number[] {
  const rows: number[] = []
  let used = Infinity
  for (const size of sizes) {
    if (used + size > most) {
      rows.push(0)
      used = 0
    }
    rows[rows.length - 1]++
    used += size
  }
  return rows
}

/** The narrowest rows that hold these sizes in this many bands, so that the bands come out even. */
function narrowest(sizes: number[], bands: number): number {
  let [low, high] = [Math.max(Math.max(...sizes), Math.ceil(sum(sizes) / bands)), sum(sizes)]
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if (pack(sizes, middle).length <= bands) high = middle
    else low = middle + 1
  }
  return low
}

export function layoutDownpour(groups: StreamGroup[], { width, height }: Area, density: number): Layout {
  if (!groups.length || width < 2 * CELL.min || height < LEAST_HEIGHT) return { groups: [], hiddenSessions: groups.length }
  const most = clamp((width < 560 ? 18 : clamp(width / 50, 22, CELL.max)) / density, CELL.min, CELL.max)
  const comfortable = clamp(12 / density, CELL.min, most)
  const bandsThatFit = Math.max(1, Math.min(6, Math.floor(height / BAND_HEIGHT)))

  // Each session needs its streams and an empty column.
  const measure = (streams: string[][]) => {
    const sizes = streams.map((ids) => ids.length + 1)
    let bands = 1
    let columns = narrowest(sizes, 1)
    while (width / columns < comfortable && bands < bandsThatFit) columns = narrowest(sizes, ++bands)
    return { sizes, columns, cell: Math.min(most, width / columns) }
  }

  let shown = groups
  let streams = groups.map((group) => group.streams.map(({ id }) => id))
  let fit = measure(streams)
  for (let gone = 1; fit.cell < CELL.min && gone <= GIVE_WAY.length; gone++) {
    const away = GIVE_WAY.slice(0, gone)
    streams = groups.map((group) => group.streams.filter(({ kind }) => !away.includes(kind)).map(({ id }) => id))
    fit = measure(streams)
  }
  if (fit.cell < CELL.min) {
    // Everyone is down to one stream, so this many fit.
    shown = keepBest(groups, Math.floor(width / (2 * CELL.min)) * bandsThatFit)
    streams = shown.map(({ streams: [main] }) => [main.id])
    fit = measure(streams)
  }

  const rows = pack(fit.sizes, fit.columns)
  const placed: Placed[] = []
  let next = 0
  rows.forEach((count, row) => {
    const members = shown.slice(next, next + count)
    const spare = (width - fit.cell * sum(fit.sizes.slice(next, next + count))) / count
    let x = 0
    members.forEach((group, i) => {
      const streamIds = streams[next + i]
      const wide = fit.cell * (streamIds.length + 1) + spare
      placed.push({
        key: group.key, x, y: (row * height) / rows.length, width: wide, height: height / rows.length,
        cell: fit.cell, frame: false, form: 'streams', streamIds, opacity: 1,
      })
      x += wide
    })
    next += count
  })
  return { groups: placed, hiddenSessions: groups.length - shown.length }
}

/** The sessions that wait for the person, then the running ones and then the most recent, still in their own order. */
function keepBest(groups: StreamGroup[], count: number): StreamGroup[] {
  if (count >= groups.length) return groups
  const best = [...groups].sort((a, b) =>
    Number(b.waiting) - Number(a.waiting) || Number(b.status === 'running') - Number(a.status === 'running') || b.activeAt - a.activeAt)
  const kept = new Set(best.slice(0, count))
  return groups.filter((group) => kept.has(group))
}

// Monitors: a wall of framed screens, one for each session.

const GAP = 8
/** With the gap around it, so what is inside is 96 by 78. */
const SCREEN = { width: 96 + GAP, height: 78 + GAP }
const BEST_SHAPE = 1.15
const TITLE_BAR = { width: 150, height: TITLE_HEIGHT + GAP }
/** How many times the space of a quiet session a running one gets. */
const RUNNING_SHARE = [1.4, 2, 2.8, 4]

interface Box extends Area { x: number; y: number }
interface Tiling { cost: number; fits: boolean; tiles: Box[] }

const NOTHING: Tiling = { cost: 0, fits: true, tiles: [] }

/** The grid whose screens have the best shape. A short last row fills the width. */
function grid(count: number, box: Box): Tiling {
  if (!count) return NOTHING
  let best = { cost: Infinity, columns: 1, fits: false }
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns)
    const last = count - (rows - 1) * columns
    const height = box.height / rows
    const cost = (inRow: number) => {
      const width = box.width / inRow
      return inRow * (Math.abs(Math.log(width / height / BEST_SHAPE)) + (width < SCREEN.width ? 4 : 0) + (height < SCREEN.height ? 4 : 0))
    }
    const total = (rows - 1) * cost(columns) + cost(last)
    if (total < best.cost) best = { cost: total, columns, fits: box.width / columns >= SCREEN.width && height >= SCREEN.height }
  }
  const { columns } = best
  const rows = Math.ceil(count / columns)
  const tiles = Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / columns)
    const width = box.width / (row === rows - 1 ? count - row * columns : columns)
    return { x: box.x + (i % columns) * width, y: box.y + (row * box.height) / rows, width, height: box.height / rows }
  })
  return { ...best, tiles }
}

/** Running sessions beside or above the quiet ones, whichever gives the best shapes. The running ones' tiles come first. */
function wall(running: number, quiet: number, box: Box): Tiling {
  if (!running || !quiet) return grid(running + quiet, box)
  let best: Tiling = { cost: Infinity, fits: false, tiles: [] }
  for (const share of RUNNING_SHARE) {
    const part = (running * share) / (running * share + quiet)
    for (const beside of [true, false]) {
      const [mine, theirs] = beside
        ? [{ ...box, width: box.width * part }, { ...box, x: box.x + box.width * part, width: box.width * (1 - part) }]
        : [{ ...box, height: box.height * part }, { ...box, y: box.y + box.height * part, height: box.height * (1 - part) }]
      const [a, b] = [grid(running, mine), grid(quiet, theirs)]
      const cost = a.cost * 1.6 + b.cost
      if (cost < best.cost) best = { cost, fits: a.fits && b.fits, tiles: [...a.tiles, ...b.tiles] }
    }
  }
  return best
}

export function layoutMonitors(groups: StreamGroup[], { width, height }: Area, density: number): Layout {
  if (!groups.length || width < SCREEN.width + GAP || height < SCREEN.height + GAP) return { groups: [], hiddenSessions: groups.length }
  const box: Box = { x: GAP / 2, y: GAP / 2, width: width - GAP, height: height - GAP }

  const attempt = (kept: StreamGroup[], isTitle: (group: StreamGroup) => boolean) => {
    const titles = kept.filter(isTitle)
    const running = kept.filter((group) => group.status === 'running' && !isTitle(group))
    const quiet = kept.filter((group) => group.status !== 'running' && !isTitle(group))
    const bars = Math.max(1, Math.min(titles.length, Math.floor(box.width / TITLE_BAR.width)))
    const barsHeight = Math.ceil(titles.length / bars) * TITLE_BAR.height
    const above = { ...box, height: box.height - barsHeight }
    if (above.height < 0) return null
    const screens = wall(running.length, quiet.length, above)
    if (!screens.fits) return null
    return [
      ...[...running, ...quiet].map((group, i) => screenAt(group, screens.tiles[i], density)),
      ...titles.map((group, i) => titleAt(group, {
        x: box.x + ((i % bars) * box.width) / bars, y: box.y + above.height + Math.floor(i / bars) * TITLE_BAR.height,
        width: box.width / bars, height: TITLE_BAR.height,
      })),
    ]
  }

  // A title has no room for the rabbit, so a session that waits keeps its streams.
  const quietTitles = ({ status, waiting }: StreamGroup) => status !== 'running' && !waiting
  const whole = attempt(groups, () => false)
    ?? attempt(groups, ({ status, waiting }) => status === 'ended' && !waiting)
    ?? attempt(groups, quietTitles)
  if (whole) return { groups: whole, hiddenSessions: 0 }

  // Too many even so. Find how many fit.
  const most = (isTitle: (group: StreamGroup) => boolean) => {
    let [low, high] = [0, groups.length]
    let best: Placed[] = []
    while (low < high) {
      const middle = Math.ceil((low + high) / 2)
      const placed = attempt(keepBest(groups, middle), isTitle)
      if (placed) [low, best] = [middle, placed]
      else high = middle - 1
    }
    return best
  }
  const best = most(quietTitles)
  const waiting = groups.filter((group) => group.waiting)
  if (best.length >= waiting.length) return { groups: best, hiddenSessions: groups.length - best.length }

  // More wait than there is room for, so the ones that did something longest ago become titles, which say that they wait.
  for (let screens = best.length; screens >= 0; screens--) {
    const onScreen = new Set(keepBest(waiting, screens))
    const placed = attempt(waiting, (group) => !onScreen.has(group))
    if (placed) return { groups: placed, hiddenSessions: groups.length - placed.length }
  }
  const titles = most(() => true)
  return { groups: titles, hiddenSessions: groups.length - titles.length }
}

const inset = ({ x, y, width, height }: Box): Box => ({ x: x + GAP / 2, y: y + GAP / 2, width: width - GAP, height: height - GAP })

function screenAt({ key, streams }: StreamGroup, tile: Box, density: number): Placed {
  const inside = inset(tile)
  const cell = clamp(Math.min((inside.width - 12) / streams.length, inside.height / 11 / density), CELL.min, CELL.max)
  return { key, ...inside, cell, frame: true, form: 'streams', streamIds: streams.map(({ id }) => id), opacity: 1 }
}

const titleAt = ({ key }: StreamGroup, tile: Box): Placed =>
  ({ key, ...inset(tile), cell: CELL.min, frame: true, form: 'title', streamIds: [], opacity: 1 })

/** Where columns of filler stand between two edges: evenly, each about as wide as a stream. Less than most of a column stays empty. */
export function fillBetween(from: number, to: number, cell: number): number[] {
  const fit = (to - from) / cell
  const count = fit < 0.7 ? 0 : Math.round(fit)
  const pitch = (to - from) / count
  return Array.from({ length: count }, (_, i) => from + (i + 0.5) * pitch - cell / 2)
}

// Moving from one layout to another

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)
const NUMBERS = ['x', 'y', 'width', 'height', 'cell', 'opacity'] as const

/**
 * Part of the way, `t` from 0 to 1. A session in only one of the two fades where it stands. With `stagger`,
 * from 0 to 1, the last session sets off that much later than the first.
 */
export function blend(from: Layout, to: Layout, t: number, stagger = 0): Layout {
  if (t <= 0) return from
  if (t >= 1) return to
  const before = new Map(from.groups.map((group) => [group.key, group]))
  const after = new Set(to.groups.map(({ key }) => key))
  const progress = (index: number) => ease(clamp(t * (1 + stagger) - (index / to.groups.length) * stagger, 0, 1))

  const arriving = to.groups.map((group, index): Placed => {
    const start = before.get(group.key) ?? { ...group, opacity: 0 }
    const moved = { ...group }
    for (const field of NUMBERS) moved[field] = start[field] + (group[field] - start[field]) * progress(index)
    return moved
  })
  const leaving = from.groups.filter(({ key }) => !after.has(key)).map((group) => ({ ...group, opacity: group.opacity * (1 - ease(t)) }))
  return { groups: [...arriving, ...leaving], hiddenSessions: to.hiddenSessions }
}

export const sameLayout = (a: Layout, b: Layout): boolean =>
  a.groups.length === b.groups.length && a.groups.every((group, i) => {
    const other = b.groups[i]
    return group.key === other.key && group.form === other.form && group.frame === other.frame
      && NUMBERS.every((field) => group[field] === other[field])
      && group.streamIds.join() === other.streamIds.join()
  })
