// Operator's own characters: jacks, cords and switches from a telephone switchboard. Each is drawn on a grid of
// 3 by 4 points, numbered 0 to b from the top left. '036' is a line through three of them, 'o4' a ring, '.4' a dot.

const SWITCHBOARD = [
  '0368b', '147 o1', '14 47a o7', 'o4 7a', 'o1 oa', '0345b', '28 ob .1', '03 o6 58',
  '012 14a', '9ab 17', '0369 o5', '258b o3', '06 28 7a', '024 48a', 'o4 .a', '.1 o7',
  '0246', '3548b', '147a 35', '147a 68', '0268b', '20863 .b', '13 15 1a', 'a6 a8 a1',
  '36 .1 .a 58', '03 ob 25', '345 678', '0369b', '2b .3 .6', '14 o7 .a',
]
/** At the top of each stream: what kind of thing it is. */
const KINDS = {
  tools: '012 1a 9ab',
  files: '02 35 68 9b',
  subagent: '13751',
  skill: '1a 35 06 28',
  about: 'o4 7a',
}

const FIRST = 0xe000
const char = (index: number) => String.fromCharCode(FIRST + index)
const STROKES = new Map([...SWITCHBOARD, ...Object.values(KINDS)].map((strokes, index) => [char(index), strokes]))

export const SWITCHBOARD_MARKS = SWITCHBOARD.map((_, index) => char(index)).join('')
export const KIND_MARKS = Object.fromEntries(Object.keys(KINDS)
  .map((kind, index) => [kind, char(SWITCHBOARD.length + index)])) as Record<keyof typeof KINDS, string>
export const MARKS = [...STROKES.keys()]

export const isMark = (glyph: string): boolean => STROKES.has(glyph)

/** Draws a mark around the middle of a character, in the current colours. */
export function drawMark(ctx: CanvasRenderingContext2D, glyph: string): void {
  const at = (point: string): [number, number] => {
    const index = parseInt(point, 16)
    return [((index % 3) - 1) * 6, (Math.floor(index / 3) - 1.5) * 5.4]
  }
  ctx.strokeStyle = ctx.fillStyle
  ctx.lineWidth = 2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const stroke of STROKES.get(glyph)!.split(' ')) {
    ctx.beginPath()
    if (stroke[0] === 'o' || stroke[0] === '.') {
      const ring = stroke[0] === 'o'
      ctx.arc(...at(stroke[1]), ring ? 3.2 : 1.8, 0, 2 * Math.PI)
      if (ring) ctx.stroke()
      else ctx.fill()
      continue
    }
    ;[...stroke].forEach((point, i) => (i ? ctx.lineTo(...at(point)) : ctx.moveTo(...at(point))))
    ctx.stroke()
  }
}
