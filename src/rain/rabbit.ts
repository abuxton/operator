export interface Hop {
  /** Counted in columns and rows, from the first of each. */
  column: number
  row: number
  /** It looks the way it goes. */
  left: boolean
  inAir: boolean
}

const HOPS_PER_SECOND = 1.7
/** The part of each hop that it is in the air. Then it sits. */
const AIR = 0.55
const HEIGHT = 0.7
/** How many hops it stays away once it has reached the bottom. */
const AWAY = 3

/** Where the rabbit is: down one row and across one column with each hop, back and forth. Null while it is away. */
export function rabbitAt(seconds: number, columns: number, rows: number): Hop | null {
  const beat = (seconds * HOPS_PER_SECOND) % (rows + AWAY)
  const from = Math.floor(beat)
  if (from >= rows - 1) return null
  const part = Math.min(1, (beat - from) / AIR)
  const swing = 2 * (columns - 1)
  const column = (hop: number) => {
    const at = swing ? hop % swing : 0
    return at < columns ? at : swing - at
  }
  const [a, b] = [column(from), column(from + 1)]
  return { column: a + (b - a) * part, row: from + part - Math.sin(part * Math.PI) * HEIGHT, left: b < a, inAir: part < 1 }
}
