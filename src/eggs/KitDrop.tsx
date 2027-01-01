import { useEffect, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { HEAD, painter, type Atlas } from '../rain/draw'
import { noise } from '../rain/engine'
import { favouring } from '../rain/glyphs'
import { useRainCanvas } from '../rain/useRainCanvas'
import { useLook } from '../theme/look'
import { BREAK_MS, DROP_MS, END_MS, flown, readPiece, stack, type Piece, type Placed } from './kit'
import styles from './KitDrop.module.css'

const PIECES = Object.values(import.meta.glob<string>('../ascii/art/kit-*.txt', { query: '?raw', import: 'default', eager: true })).map(readPiece)
const STILL_MS = 3000
const CELL = { width: 10, height: 17 }
/** How many characters of rain hang above a piece while it falls. */
const TRAIL = 9

interface Scene {
  size: string
  columns: number
  rows: number
  cell: { cellWidth: number; cellHeight: number }
  pile: Placed[]
  pictures: Map<Piece, HTMLCanvasElement>
  /** Every character of the finished pile. */
  letters: { glyph: string; column: number; row: number }[]
}

/** One piece, drawn once: its characters, on the background from its left edge to its right one. */
function pictureOf({ rows, width }: Piece, { color, background }: Atlas, { cellWidth, cellHeight }: Scene['cell'], ratio: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width * cellWidth * ratio)
  canvas.height = Math.ceil(rows.length * cellHeight * ratio)
  const ctx = canvas.getContext('2d')!
  ctx.scale(ratio, ratio)
  ctx.font = `700 ${cellHeight * 0.88}px "JetBrains Mono", monospace`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  rows.forEach((row, y) => {
    const from = row.search(/\S/)
    ctx.fillStyle = background
    ctx.fillRect(from * cellWidth, y * cellHeight, (row.length - from) * cellWidth, cellHeight)
    ctx.fillStyle = color
    ;[...row].forEach((glyph, x) => ctx.fillText(glyph, (x + 0.5) * cellWidth, (y + 0.5) * cellHeight))
  })
  return canvas
}

function sceneOf(width: number, height: number, atlas: Atlas, seed: number): Scene {
  const ratio = Math.min(2, devicePixelRatio)
  // On a large screen everything is larger, so that there is never more to draw.
  const size = Math.max(1, width / (160 * CELL.width), height / (70 * CELL.height))
  const [columns, rows] = [Math.floor(width / (CELL.width * size)), Math.ceil(height / (CELL.height * size))]
  const cell = { cellWidth: width / columns, cellHeight: height / rows }
  const pile = stack(PIECES, columns, rows, seed)
  return {
    size: `${width} ${height}`, columns, rows, cell, pile,
    pictures: new Map(PIECES.map((piece) => [piece, pictureOf(piece, atlas, cell, ratio)])),
    letters: pile.flatMap(({ piece, column, row }) => piece.rows.flatMap((line, y) => [...line].flatMap((glyph, x) => (glyph === ' ' ? [] : [{ glyph, column: column + x, row: row + y }])))),
  }
}

/** A delivery: kit falls out of the rain and piles up until the window is full, then turns back into rain. */
export function KitDrop({ onDone }: { onDone(): void }) {
  const { atlas, moving } = useLook()
  const seed = useMemo(() => Math.floor(Math.random() * 1e6), [])
  const scene = useRef<Scene | null>(null)
  const time = useRef(0)
  const done = useRef(onDone)
  done.current = onDone

  useEffect(() => {
    const end = () => done.current()
    // Before anything else answers it: this key only ends the drop.
    const onKey = (event: KeyboardEvent) => {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) end()
    }
    const onHide = () => { if (document.hidden) end() }
    window.addEventListener('keydown', onKey, true)
    document.addEventListener('visibilitychange', onHide)
    const still = moving ? undefined : setTimeout(end, STILL_MS)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      document.removeEventListener('visibilitychange', onHide)
      clearTimeout(still)
    }
  }, [moving])

  const canvas = useRainCanvas(moving, (ctx, width, height, dt) => {
    if (scene.current?.size !== `${width} ${height}`) scene.current = sceneOf(width, height, atlas, seed)
    const { pile, pictures, letters, cell, rows } = scene.current
    const { cellWidth, cellHeight } = cell
    time.current += dt
    const now = moving ? time.current : DROP_MS
    if (now >= END_MS) return done.current()
    const leaving = Math.max(0, now - BREAK_MS) / (END_MS - BREAK_MS)

    ctx.globalAlpha = Math.min(1, now / 500) * (1 - Math.max(0, leaving * 2 - 1))
    ctx.fillStyle = atlas.background
    ctx.fillRect(0, 0, width, height)
    ctx.globalAlpha = 1
    const paint = painter(ctx, atlas)
    const glyphs = favouring(undefined, atlas.glyphs)
    const any = (...of: number[]) => glyphs[Math.floor(noise(seed, ...of) * glyphs.length)]

    if (!leaving) {
      pile.forEach(({ piece, column, row }, index) => {
        const way = flown(pile, index, now)
        if (!way) return
        const above = piece.rows.length + TRAIL
        const y = (way * (row + above) - above) * cellHeight
        if (way < 1) {
          for (let x = 0; x < piece.width; x += 2) {
            const length = 3 + noise(seed, index, x) * (TRAIL - 3)
            for (let n = 1; n < length; n++) paint(any(index, x, n, Math.floor(now / 90)), n === 1 ? HEAD : atlas.color, (column + x) * cellWidth, y - n * cellHeight, cell, 1 - n / length)
          }
        }
        ctx.globalAlpha = 1
        ctx.drawImage(pictures.get(piece)!, column * cellWidth, y, piece.width * cellWidth, piece.rows.length * cellHeight)
      })
      return
    }
    // The pile lets go from below, column by column, and what falls is rain again.
    const since = now - BREAK_MS
    for (const { glyph, column, row } of letters) {
      const loose = Math.max(0, since - noise(seed, column, 7) * 450 - (1 - row / rows) * 300) / 1000
      const y = row + 90 * loose * loose
      if (y < rows) paint(loose ? any(column, row, Math.floor(now / 120)) : glyph, loose && noise(seed, column, row, 2) > 0.9 ? HEAD : atlas.color, column * cellWidth, y * cellHeight, cell, 1 - leaving * 0.6)
    }
  })

  return createPortal(<canvas ref={canvas} className={styles.drop} aria-hidden="true" data-kit={moving ? 'falling' : 'still'} onMouseDown={(event) => event.preventDefault()} onClick={onDone} />, document.body)
}
