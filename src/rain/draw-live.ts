import type { Layout } from '../../core/rain-layout'
import type { WorkloadStream } from '../../core/workload'
import { HEAD, painter, putIcon, type Atlas } from './draw'
import { behindDrop, hash, noise } from './engine'
import { rowsOf, TALL } from './fill'
import { favouring } from './glyphs'
import { ICONS, RABBIT } from './icons'
import type { Live } from './live'
import { rabbitAt, type Hop } from './rabbit'

const RESTING = 0.15
/** Rows left for the head before a stream spells its label. */
const LABEL_FROM = 2
/** A session's streams share its colour. These tones tell them apart, subtly, and its agent's leads. */
const TONE: Record<WorkloadStream['kind'], number> = { main: 1, where: 0.6, state: 0.84, doing: 0.5, context: 0.72 }

export interface AgentRain { color: string; glyphs?: string; sigil: string; icon?: string }

/** Draws one frame. The `hot` session spells its labels as `decoded` goes from 0 to 1, while the others dim. A rabbit hops through each of those `waiting`. `plain` keeps every mark at full strength. */
export function drawLive(
  ctx: CanvasRenderingContext2D, live: Live, layout: Layout, atlas: Atlas, agents: Map<string, AgentRain>,
  hot: string | null, decoded: number, waiting: string[], plain = false,
): void {
  const put = painter(ctx, atlas)
  const places = new Map(layout.groups.map((group) => [group.key, group]))
  const rabbits = new Map<string, Hop & { x: number; y: number }>()
  for (const key of waiting) {
    const place = places.get(key)
    if (place?.form !== 'streams') continue
    const { y, rows, pitch } = rowsOf(place)
    const columns = place.streamIds.length
    // The top row is for the marks. Each session's rabbit sets off at its own moment.
    const hop = rabbitAt(live.elapsed / 1000 + noise(hash(key), 0) * 20, columns, rows - 1)
    if (hop) rabbits.set(key, { ...hop, x: place.x + (place.width - columns * place.cell) / 2 + hop.column * place.cell, y: y + (hop.row + 1) * pitch })
  }
  const glyphSets = new Map<string, string>()

  for (const stream of live.streams.values()) {
    const place = places.get(stream.key)
    if (!place || place.form !== 'streams') continue
    const agent = agents.get(stream.agent)
    let glyphs = glyphSets.get(stream.agent)
    if (!glyphs) glyphSets.set(stream.agent, glyphs = favouring(agent?.glyphs, atlas.glyphs))
    const color = agent?.color ?? atlas.color
    const isHot = stream.key === hot
    const strength = place.opacity * stream.shown * (hot && !isHot ? 1 - 0.65 * decoded : 1)

    const { y, rows, pitch, ...cell } = rowsOf(place)
    const columns = live.columns.get(stream.key)?.now ?? 1
    const x = place.x + (place.width - columns * place.cell) / 2 + stream.slot * place.cell
    const length = Math.max(3, rows * stream.length * 0.8)
    const label = isHot ? [...stream.label] : []
    const spelled = isHot ? Math.ceil(decoded * rows) : 0

    const tone = TONE[stream.kind]
    // Of the marks, only the rabbit is white. A mark's tone changes less than its rain's, so that it stays readable.
    const lit = plain ? place.opacity * stream.shown : strength * (stream.mark === 'waiting' ? 1 : (0.55 + 0.45 * stream.brightness) * (0.6 + 0.4 * tone))
    if (stream.mark) putIcon(ctx, atlas, stream.mark === 'waiting' ? RABBIT : ICONS[stream.mark], stream.mark === 'waiting' ? HEAD : color, x, y, cell, lit)
    else if (agent?.icon) putIcon(ctx, atlas, agent.icon, color, x, y, cell, lit)
    else put(agent?.sigil ?? '?', color, x, y, cell, lit)
    const rabbit = rabbits.get(stream.key)

    for (let row = 1; row < rows; row++) {
      if (rabbit && Math.hypot(rabbit.x - x, rabbit.y - y - row * pitch) < place.cell && row >= spelled) continue
      const behind = behindDrop(stream.travel - row, length)
      const trail = Math.max(0, 1 - behind / length)
      const letter = row < spelled ? label[row - LABEL_FROM] : undefined
      if (letter !== undefined) {
        // The label stays put while the rain runs through it.
        put(letter, HEAD, x, y + row * pitch, cell, strength * (0.72 + 0.28 * trail))
        continue
      }
      const isHead = behind < 1 && stream.velocity > 1 && stream.brightness > 0.45
      // Each character changes every few seconds, at its own moment.
      const turn = Math.floor(live.elapsed / 1400 + noise(stream.seed, row, 4) * 8)
      const glyph = glyphs[Math.floor(noise(stream.seed, row, turn) * glyphs.length)]
      put(glyph, isHead ? HEAD : color, x, y + row * pitch, cell,
        tone * (RESTING + trail * 0.92 * stream.brightness) * strength * (isHot ? 1 - 0.6 * decoded : 1))
    }
  }
  for (const [key, { x, y, left, inAir }] of rabbits) {
    const { cell, opacity } = places.get(key)!
    // It makes way for what the session spells.
    const shown = key === hot ? 1 - decoded : hot ? 1 - 0.65 * decoded : 1
    putIcon(ctx, atlas, RABBIT, HEAD, x, y, { cellWidth: cell, cellHeight: cell * TALL }, opacity * shown, { size: 1.4, flip: left, tilt: inAir ? (left ? -0.25 : 0.25) : 0 })
  }
  ctx.globalAlpha = 1
}
