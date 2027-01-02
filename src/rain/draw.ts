import type { RainGlyphs } from '../../core/settings'
import { behindHead, noise, phase, resolvingFor, RESTING, type RainState } from './engine'
import { DRAWABLE, glyphsFor, KATAKANA } from './glyphs'
import { RABBIT } from './icons'
import { inkOf } from './ink'
import { drawMark, isMark } from './marks'

const CELL = { width: 20, height: 24, pad: 8, scale: 2 }
const TILE = { width: (CELL.width + 2 * CELL.pad) * CELL.scale, height: (CELL.height + 2 * CELL.pad) * CELL.scale }
const PER_LINE = Math.floor(4000 / TILE.width)
const LINES = Math.ceil(DRAWABLE.length / PER_LINE)
/** A larger picture than this can't stay on every graphics card. It is then sent there again for each frame, which takes ten times as long. */
export const LARGEST = 4096
const trial = (key: string, usual: number) => Number(localStorage.getItem(key) ?? usual)
const PER_SHEET = trial('perSheet', 17)
const INDEX = new Map(DRAWABLE.map((glyph, index) => [glyph, index]))

/** The colour name of a drop's head. */
export const HEAD = 'head'

/** The size of each picture that so many colours need. */
export const sheetsFor = (colors: number): { width: number; height: number }[] =>
  Array.from({ length: Math.ceil(colors / PER_SHEET) }, (_, sheet) => ({ width: PER_LINE * TILE.width, height: LINES * TILE.height * Math.min(PER_SHEET, colors - sheet * PER_SHEET) }))

/** Every character, drawn once in every colour, glow included. Copying these is far cheaper than drawing text. */
export interface Atlas {
  /** As many as the colours need: each agent brings one. */
  sheets: HTMLCanvasElement[]
  /** Which block of lines holds each colour, counted through all sheets. */
  blocks: Map<string, number>
  color: string
  head: string
  glow: number
  /** The part of each character's tile to copy, as `inkOf` gives it. */
  ink: Int16Array
  background: string
  /** Which characters streams are made of. */
  glyphs: RainGlyphs
}

export interface RainColors {
  background: string
  color: string
  head: string
  /** Colours that targets ask for with `accent`. */
  accents: string[]
  /** 0 to 1. */
  glow: number
  glyphs: RainGlyphs
}

export function createAtlas({ background, color, head, accents, glow, glyphs }: RainColors): Atlas {
  const colors = [...new Set([color, ...accents])]
  const want = trial('colors', 0)
  for (let n = 0; want && colors.length + 1 < want; n++) colors.push(`rgb(${n} 200 ${n})`)
  console.log('ATLAS colors', colors.length + 1)
  const sheets = sheetsFor(colors.length + 1).map((size) => Object.assign(document.createElement('canvas'), size))
  const contexts = sheets.map((sheet) => sheet.getContext('2d')!)
  const draw = (to: CanvasRenderingContext2D, fill: string, shadow: string, block: number) => {
    to.textAlign = 'center'
    to.textBaseline = 'middle'
    to.fillStyle = fill
    to.shadowColor = shadow
    to.shadowBlur = glow * 7 * CELL.scale
    DRAWABLE.forEach((glyph, index) => {
      to.save()
      to.translate(
        ((index % PER_LINE) + 0.5) * TILE.width,
        (block * LINES + Math.floor(index / PER_LINE) + 0.5) * TILE.height,
      )
      // Katakana is mirrored, as pattern rather than text. Digits and letters stay readable.
      const katakana = KATAKANA.includes(glyph)
      to.scale(katakana ? -CELL.scale : CELL.scale, CELL.scale)
      to.font = katakana || /\d/.test(glyph) ? '21px DotGothic16, monospace' : '700 19px "JetBrains Mono", monospace'
      if (isMark(glyph)) drawMark(to, glyph)
      else to.fillText(glyph, 0, 0)
      to.restore()
    })
  }
  ;[head, ...colors].forEach((fill, block) => draw(contexts[Math.floor(block / PER_SHEET)], fill, block === 0 ? color : fill, block % PER_SHEET))

  // Measured on a canvas of its own, because reading from one can take it off the graphics card. Every colour has the same shapes.
  const probe = document.createElement('canvas')
  Object.assign(probe, { width: PER_LINE * TILE.width, height: LINES * TILE.height })
  const probeCtx = probe.getContext('2d', { willReadFrequently: true })!
  draw(probeCtx, color, color, 0)
  const ink = inkOf(probeCtx.getImageData(0, 0, probe.width, probe.height), TILE, DRAWABLE.length, PER_LINE)

  return { sheets, blocks: new Map([[HEAD, 0], ...colors.map((each, i) => [each, i + 1] as const)]), color, head, glow, ink, background, glyphs }
}

export interface Grid { cellWidth: number; cellHeight: number }

export type Painter = (glyph: string, color: string, x: number, y: number, cell: Grid, alpha: number) => void

/** Copies characters from the atlas. One that isn't there, such as an accented letter in a title, is written as text. */
export function painter(ctx: CanvasRenderingContext2D, atlas: Atlas): Painter {
  return (glyph, color, x, y, { cellWidth, cellHeight }, alpha) => {
    if (alpha < 0.02 || glyph === ' ') return
    ctx.globalAlpha = Math.min(1, alpha)
    const index = INDEX.get(glyph)
    if (index === undefined) {
      const { fillStyle } = ctx
      ctx.fillStyle = atlas.color
      ctx.font = `700 ${cellHeight * 0.75}px "JetBrains Mono", monospace`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(glyph, x + cellWidth / 2, y + cellHeight / 2, cellWidth)
      ctx.fillStyle = fillStyle
      return
    }
    const [scaleX, scaleY] = [cellWidth / CELL.width, cellHeight / CELL.height]
    const block = atlas.blocks.get(color) ?? atlas.blocks.get(atlas.color)!
    const at = index * 4
    const [left, top, width, height] = [atlas.ink[at], atlas.ink[at + 1], atlas.ink[at + 2], atlas.ink[at + 3]]
    ctx.drawImage(
      atlas.sheets[Math.floor(block / PER_SHEET)],
      (index % PER_LINE) * TILE.width + left, ((block % PER_SHEET) * LINES + Math.floor(index / PER_LINE)) * TILE.height + top, width, height,
      x + (left / CELL.scale - CELL.pad) * scaleX, y + (top / CELL.scale - CELL.pad) * scaleY, (width / CELL.scale) * scaleX, (height / CELL.scale) * scaleY,
    )
  }
}

const stamps = new WeakMap<Atlas, Map<string, HTMLCanvasElement>>()

/** One icon or the rabbit in one colour, drawn once and kept for as long as the atlas. */
function stampOf(atlas: Atlas, icon: string, color: string): HTMLCanvasElement {
  let kept = stamps.get(atlas)
  if (!kept) stamps.set(atlas, kept = new Map())
  const known = kept.get(`${color} ${icon}`)
  if (known) return known
  const canvas = document.createElement('canvas')
  Object.assign(canvas, TILE)
  const ctx = canvas.getContext('2d')!
  ctx.translate(TILE.width / 2, TILE.height / 2)
  ctx.scale(CELL.scale, CELL.scale)
  ctx.fillStyle = ctx.strokeStyle = color === HEAD ? atlas.head : color
  ctx.shadowColor = color === HEAD ? atlas.color : color
  ctx.shadowBlur = atlas.glow * 7 * CELL.scale
  if (icon === RABBIT) {
    ctx.scale(1, -1)
    ctx.font = '700 21px "JetBrains Mono", monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(RABBIT, 0, 1)
  } else {
    ctx.scale(0.74, 0.74)
    ctx.translate(-12, -12)
    ctx.lineWidth = 2.3
    ctx.lineCap = ctx.lineJoin = 'round'
    ctx.stroke(new Path2D(icon))
  }
  kept.set(`${color} ${icon}`, canvas)
  return canvas
}

/** Draws an icon, or the rabbit, over one character's place. `tilt` is in radians, and `flip` makes it look the other way. */
export function putIcon(ctx: CanvasRenderingContext2D, atlas: Atlas, icon: string, color: string, x: number, y: number, { cellWidth, cellHeight }: Grid, alpha: number, { tilt = 0, flip = false, size = 1 } = {}): void {
  if (alpha < 0.02) return
  const [width, height] = [(CELL.width + 2 * CELL.pad) * (cellWidth / CELL.width), (CELL.height + 2 * CELL.pad) * (cellHeight / CELL.height)]
  ctx.save()
  ctx.globalAlpha = Math.min(1, alpha)
  ctx.translate(x + cellWidth / 2, y + cellHeight / 2)
  ctx.rotate(tilt)
  ctx.scale(flip ? -size : size, size)
  ctx.drawImage(stampOf(atlas, icon, color), -width / 2, -height / 2, width, height)
  ctx.restore()
}

/** Draws one frame. With a `hot` target, its streams stand out and the others dim. */
export function drawRain(ctx: CanvasRenderingContext2D, state: RainState, atlas: Atlas, grid: Grid, hot?: string | null): void {
  const { cellWidth, cellHeight } = grid
  const paint = painter(ctx, atlas)
  const put = (glyph: string, color: string, column: number, y: number, alpha: number) =>
    paint(glyph, color, column * cellWidth, y, grid, alpha)

  const total = state.rows * cellHeight
  const resolving = phase(state) === 'resolving' ? resolvingFor(state) : null
  if (state.mode === 'load') {
    ctx.globalAlpha = 1
    ctx.fillStyle = atlas.background
    if (resolving === null) ctx.fillRect(0, 0, state.columns * cellWidth, total)
  }

  state.streams.forEach((stream, column) => {
    const color = stream.target.accent ?? atlas.color
    const glyphs = glyphsFor(stream.target, atlas.glyphs)
    const emphasis = !hot ? 1 : hot === stream.target.id ? 1.6 : 0.4
    const resting = RESTING[state.mode]
    const glyphAt = (row: number) => {
      // Each character changes every few seconds, at its own moment.
      const turn = Math.floor(state.elapsed / 1400 + noise(state.seed, column, row, 4) * 8)
      return glyphs[Math.floor(noise(state.seed, column, row, turn) * glyphs.length)]
    }

    // While resolving, a bright edge runs down each column and leaves the screen uncovered above it.
    let edge = 0
    if (resolving !== null) {
      const progress = Math.max(0, Math.min(1, (resolving - stream.delay * 160) / 340))
      edge = progress * total
      if (progress === 1) return
      ctx.globalAlpha = 1
      ctx.fillRect(column * cellWidth - 0.5, edge, cellWidth + 1, total - edge)
      if (progress > 0) put(glyphAt(1), HEAD, column, edge - cellHeight / 2, 1)
    }

    for (let row = Math.ceil(edge / cellHeight); row < state.rows; row++) {
      const behind = behindHead(state, stream, row)
      if (behind === null) continue
      const trail = Math.max(0, 1 - behind / stream.length)
      const head = behind < 1 && stream.velocity > 0 && stream.brightness > 0.45
      put(glyphAt(row), head ? HEAD : color, column, row * cellHeight, (resting + trail * 0.92 * stream.brightness) * emphasis)
    }
  })
  ctx.globalAlpha = 1
}

/** Matches a canvas to its size on screen, sharp on any display, and clears it unless told to keep what is there. */
export function fitCanvas(canvas: HTMLCanvasElement, keep = false): { ctx: CanvasRenderingContext2D; width: number; height: number } {
  const { clientWidth: width, clientHeight: height } = canvas
  // Capped, so a very large screen doesn't cost more than it can show.
  const ratio = Math.min(2, devicePixelRatio, Math.max(1, Math.sqrt(9e6 / (width * height || 1))))
  const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)]
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  if (!keep) ctx.clearRect(0, 0, width, height)
  return { ctx, width, height }
}
