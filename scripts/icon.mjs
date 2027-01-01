// Draws the app's icon into build/, from the map below. Run it after changing the map: node scripts/icon.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'

// One character is one pixel of the smallest icon, so it stays sharp at 16 by 16. Higher numbers are brighter.
// Three made-up characters fall down the middle, between two fainter streams.
const MAP = [
  '................',
  '..1...222222....',
  '..1.......2..11.',
  '.11...22222...1.',
  '..1......2....1.',
  '................',
  '......3..3......',
  '.11..333333..11.',
  '..1...3..3...1..',
  '.11...3.33...11.',
  '................',
  '.1...444444..11.',
  '.11..4..4.4...1.',
  '.1......4.4..11.',
  '......44.4......',
  '................',
]
const SHADES = { '.': [4, 13, 8], 1: [9, 66, 30], 2: [0, 143, 52], 3: [0, 224, 76], 4: [214, 255, 226] }
const SIZE = 1024

/** How much of a pixel is inside a square with round corners, from 0 to 1. */
function coverage(x, y, margin, radius) {
  const half = SIZE / 2
  const from = (at) => Math.max(Math.abs(at + 0.5 - half) - (half - margin - radius), 0)
  return Math.min(Math.max(radius + 0.5 - Math.hypot(from(x), from(y)), 0), 1)
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data])
  const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)]
  length.writeUInt32BE(data.length)
  sum.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, sum])
}

function draw(margin, radius) {
  const cell = (SIZE - 2 * margin) / MAP.length
  const at = (value) => Math.min(Math.max(Math.floor((value - margin) / cell), 0), MAP.length - 1)
  const pixels = Buffer.alloc(SIZE * (SIZE * 4 + 1))
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      pixels.set([...SHADES[MAP[at(y)][at(x)]], Math.round(255 * coverage(x, y, margin, radius))], y * (SIZE * 4 + 1) + 1 + x * 4)
    }
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(SIZE, 0)
  header.writeUInt32BE(SIZE, 4)
  header.set([8, 6], 8) // 8 bits each of red, green, blue and alpha
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(pixels, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ])
}

mkdirSync('build', { recursive: true })
writeFileSync('build/icon.png', draw(0, 128))
// Apple's icons leave room around the shape, and have rounder corners.
writeFileSync('build/icon-mac.png', draw(96, 186))
