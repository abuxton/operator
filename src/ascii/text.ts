// Block letters on a grid 5 pixels high, one string of rows per letter.
const LETTERS: Record<string, string> = {
  A: '01110 10001 11111 10001 10001', B: '11110 10001 11110 10001 11110', C: '01111 10000 10000 10000 01111',
  D: '11110 10001 10001 10001 11110', E: '11111 10000 11110 10000 11111', F: '11111 10000 11110 10000 10000',
  G: '01111 10000 10011 10001 01111', H: '10001 10001 11111 10001 10001', I: '111 010 010 010 111',
  K: '10001 10010 11100 10010 10001', L: '10000 10000 10000 10000 11111', M: '10001 11011 10101 10001 10001',
  N: '10001 11001 10101 10011 10001', O: '01110 10001 10001 10001 01110', P: '11110 10001 11110 10000 10000',
  R: '11110 10001 11110 10010 10001', S: '01111 10000 01110 00001 11110', T: '11111 00100 00100 00100 00100',
  U: '10001 10001 10001 10001 01110', V: '10001 10001 01010 01010 00100', W: '10001 10001 10101 11011 10001',
  Y: '10001 01010 00100 00100 00100',
}

/** A word in block letters, three lines high. Upper case only. */
export function banner(word: string): string {
  const letters = [...word].map((letter) => {
    if (!LETTERS[letter]) throw new Error(`There is no block letter for "${letter}"`)
    return LETTERS[letter].split(' ')
  })
  const row = (y: number) => letters.map((rows) => rows[y] ?? '0'.repeat(rows[0].length)).join('0')
  // Two rows of pixels per line of text.
  return [0, 2, 4].map((y) => {
    const [upper, lower] = [row(y), row(y + 1)]
    return [...upper].map((pixel, x) => ' ▀▄█'[Number(pixel) + 2 * Number(lower[x])]).join('')
  }).join('\n')
}

/** A meter: `bar(0.61, 8)` is `▮▮▮▮▮▯▯▯`. */
export function bar(value: number, width: number): string {
  const filled = Math.round(Math.max(0, Math.min(1, value || 0)) * width)
  return '▮'.repeat(filled) + '▯'.repeat(width - filled)
}

const LEVELS = '▁▂▃▄▅▆▇█'

/** One column of a chart: from nothing, `·`, to full, `█`. */
export const column = (value: number): string => (value > 0 ? LEVELS[Math.max(0, Math.ceil(Math.min(1, value) * 8) - 1)] : '·')

export function spark(values: number[]): string {
  const min = Math.min(...values)
  const range = Math.max(...values) - min
  return values.map((value) => LEVELS[range ? Math.round(((value - min) / range) * 7) : 3]).join('')
}
