// The icon in the menu bar, as a map of pixels: our own drawing, sharp at any size. Each digit is how solid a
// pixel is, in quarters. macOS colours it to suit the menu bar.

const RAIN = [
  '................',
  '..22........22..',
  '..22...22...22..',
  '.......22.......',
  '..33........33..',
  '..33...33...33..',
  '.......33.......',
  '..44........44..',
  '..44...44...44..',
  '.......44.......',
  '..44............',
  '..44...44.......',
  '.......44.......',
  '.......44.......',
  '................',
  '................',
]
/** The white rabbit of the rain: an upside-down R. */
const RABBIT = [
  '................',
  '...444....444...',
  '...444....444...',
  '....444...444...',
  '.....444..444...',
  '......444.444...',
  '....444444444...',
  '...4444444444...',
  '..4444....444...',
  '..444.....444...',
  '..444.....444...',
  '..4444....444...',
  '...4444444444...',
  '....444444444...',
  '................',
  '................',
]
export const ICON_SIZE = 16

/** Black pixels for Electron's `createFromBitmap`, four bytes each, `scale` times as large. */
export function trayBitmap(waiting: boolean, scale: number): Buffer {
  const map = waiting ? RABBIT : RAIN
  const size = ICON_SIZE * scale
  const pixels = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const solid = Number(map[Math.floor(y / scale)][Math.floor(x / scale)]) || 0
      pixels[(y * size + x) * 4 + 3] = Math.round((solid / 4) * 255)
    }
  }
  return pixels
}
