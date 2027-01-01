// An operator's cord switchboard, seen from the operator's chair: agent lamps along the top, a panel
// of jacks with a lamp over each, and a shelf of plugs. As it starts, plugs rise from the shelf on
// their cords, and the lamp over a jack comes on when its plug goes in.

export const COLUMNS = 93
export const ROWS = 24
/** When the last plug is in and has stopped swaying, in milliseconds. */
export const SETTLED_MS = 1800

const CENTRE = 46
const [LEFT, RIGHT] = [4, 88]
const AGENT_SLOTS = 5
const AGENT_WIDTH = 16
const JACK_ROWS = [6, 8, 10, 12]
const JACKS = 13
const SHELF = 14
const PLUGS = 11
const PLUG_ROW = SHELF + 4
const jackX = (jack: number) => 10 + jack * 6
const plugX = (plug: number) => 16 + plug * 6

/** Which plug goes into which jack, in the order they go in. Crossing cords are what make it a switchboard. */
const CALLS = [
  { plug: 2, jack: 5, row: 1 }, { plug: 8, jack: 7, row: 0 }, { plug: 0, jack: 0, row: 2 }, { plug: 6, jack: 9, row: 1 },
  { plug: 10, jack: 12, row: 2 }, { plug: 4, jack: 2, row: 0 }, { plug: 9, jack: 10, row: 3 },
]
const FIRST_MS = 120
const EVERY_MS = 180
const RISE_MS = 380
const SWAY_MS = 220
const AGENT_MS = 160
const STEPS = 200
/** Characters that sit high, in the middle and low on their line, so that a flat cord looks smooth. */
const HEIGHTS = `'-.`

/** The drawing in layers of equal size, because each has its own colour. A character is only ever in one. */
export interface Board { panel: string; cords: string; lamps: string }

type Layer = keyof Board
type Point = [x: number, y: number]

const curve = (from: Point, bend1: Point, bend2: Point, to: Point, t: number): Point => {
  const [a, b, c, d] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3]
  return [a * from[0] + b * bend1[0] + c * bend2[0] + d * to[0], a * from[1] + b * bend1[1] + c * bend2[1] + d * to[1]]
}

const shorten = (name: string) => (name.length < AGENT_WIDTH ? name : `${name.slice(0, AGENT_WIDTH - 3)}..`)

/** The board `time` milliseconds after it starts, with a lit lamp for each agent. */
export function renderSwitchboard(time: number, agents: string[]): Board {
  const cells = Array.from({ length: ROWS }, () => Array.from({ length: COLUMNS }, () => ({ layer: 'panel' as Layer, mark: ' ' })))
  const put = (x: number, y: number, text: string, layer: Layer = 'panel') => [...text].forEach((mark, i) => {
    const cell = cells[y]?.[Math.round(x) + i]
    if (cell) Object.assign(cell, { layer, mark })
  })
  const centred = (x: number, y: number, text: string, layer?: Layer) => put(x - Math.floor(([...text].length - 1) / 2), y, text, layer)

  drawCabinet(put)

  const names = agents.length > AGENT_SLOTS ? [...agents.slice(0, AGENT_SLOTS - 1), `+${agents.length - AGENT_SLOTS + 1} more`] : agents
  for (let slot = 0; slot < AGENT_SLOTS; slot++) {
    const x = CENTRE + (slot - (AGENT_SLOTS - 1) / 2) * AGENT_WIDTH
    const lit = slot < names.length && time >= (slot + 1) * AGENT_MS
    centred(x, 2, lit ? '(@)' : '( )', lit ? 'lamps' : 'panel')
    centred(x, 3, lit ? shorten(names[slot]) : '- - - -', lit ? 'cords' : 'panel')
  }

  for (const y of JACK_ROWS) for (let jack = 0; jack < JACKS; jack++) {
    put(jackX(jack), y - 1, '.')
    put(jackX(jack) - 1, y, '(o)')
  }

  const calls = CALLS.map((call, order) => ({ ...call, since: time - FIRST_MS - order * EVERY_MS }))
  for (let plug = 0; plug < PLUGS; plug++) {
    const lifted = calls.some((call) => call.plug === plug && call.since > 0)
    put(plugX(plug), PLUG_ROW - 1, lifted ? ' ' : '!', 'cords')
    put(plugX(plug), PLUG_ROW, lifted ? 'o' : 'H', lifted ? 'panel' : 'cords')
  }

  for (const { plug, jack, row, since } of calls) {
    if (since <= 0) continue
    const rise = 1 - (1 - Math.min(1, since / RISE_MS)) ** 3
    const hole: Point = [plugX(plug), PLUG_ROW]
    const x = hole[0] + (jackX(jack) - hole[0]) * rise
    const y = PLUG_ROW - 1 + (JACK_ROWS[row] - PLUG_ROW + 1) * rise
    // A cord swings a little once its plug is in.
    const settling = Math.max(0, 1 - Math.max(0, since - RISE_MS) / SWAY_MS)
    const sway = Math.sin(since / 45) * 2.5 * settling
    const drop = hole[1] - y
    const along = (t: number) => curve([x, y + 1], [x + sway, y + drop * 0.7], [hole[0] - sway, y + drop * 0.5], hole, t)
    let last = ''
    for (let step = 0; step <= STEPS; step++) {
      const at = along(step / STEPS)
      const next = along((step + 1) / STEPS)
      const [column, line] = at.map(Math.round)
      const slope = (next[0] - at[0]) / Math.max(0.001, Math.abs(next[1] - at[1]))
      const flat = Math.abs(slope) > 2.2
      // One character for each line where the cord is steep, and for each column where it is flat.
      const place = flat ? `column ${column}` : `line ${line}`
      if (place === last) continue
      last = place
      put(column, line, flat ? HEIGHTS[Math.floor((at[1] - line + 0.5) * 2.99)] : slope > 0.6 ? '\\' : slope < -0.6 ? '/' : '|', 'cords')
    }
    put(x - 1, y, '[H]', 'cords')
    put(x, y + 1, 'H', 'cords')
    if (since >= RISE_MS) put(jackX(jack) - 1, JACK_ROWS[row] - 1, '(@)', 'lamps')
  }

  const layer = (wanted: Layer) => cells.map((line) => line.map((cell) => (cell.layer === wanted ? cell.mark : ' ')).join('')).join('\n')
  return { panel: layer('panel'), cords: layer('cords'), lamps: layer('lamps') }
}

/** The wooden case, the panel and the shelf, with nothing on them. */
function drawCabinet(put: (x: number, y: number, text: string) => void): void {
  const inside = RIGHT - LEFT - 1
  put(LEFT - 1, 0, `.${'='.repeat(inside + 2)}.`)
  for (let y = 1; y < SHELF; y++) put(LEFT, y, `|${' '.repeat(inside)}|`)
  for (const y of [1, SHELF - 1]) put(LEFT, y, `|${(y === 1 ? ' ' : '_').repeat(inside)}|`)
  put(LEFT, 4, `|${'-'.repeat(inside)}|`)
  // The shelf slopes towards the operator, so it widens.
  for (let y = SHELF; y < SHELF + 7; y++) {
    const out = Math.min(LEFT, y - SHELF + 1)
    put(LEFT - out, y, `/${' '.repeat(inside + 2 * out)}\\`)
  }
  for (let plug = 0; plug < PLUGS; plug++) put(plugX(plug) - 1, SHELF + 6, plug % 3 ? '[/]' : '[\\]')
  put(0, SHELF + 7, `|${'='.repeat(COLUMNS - 2)}|`)
  put(0, SHELF + 8, `'${'-'.repeat(COLUMNS - 2)}'`)
  for (let y = SHELF + 9; y < ROWS; y++) put(LEFT + 2, y, `|${(y % 2 ? ': ' : ' :').repeat(inside).slice(0, inside - 4)}|`)
}
