import { TITLE_HEIGHT, type Layout } from '../../core/rain-layout'
import { HEAD, painter, type Atlas } from './draw'
import { behindDrop, noise } from './engine'
import { favouring } from './glyphs'
import type { Live } from './live'
import { KIND_MARKS } from './marks'

/** How much taller than wide a character is. */
const TALL = 1.16
const PAD = 4
const RESTING = 0.15
/** Rows left for the head before a stream spells its label. */
const LABEL_FROM = 2

export interface AgentRain { color: string; glyphs?: string; sigil: string }

/** Draws one frame. The `hot` session spells its labels as `decoded` goes from 0 to 1, while the others dim. */
export function drawLive(
  ctx: CanvasRenderingContext2D, live: Live, layout: Layout, atlas: Atlas, agents: Map<string, AgentRain>,
  hot: string | null, decoded: number,
): void {
  const put = painter(ctx, atlas)
  const places = new Map(layout.groups.map((group) => [group.key, group]))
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

    const cell = { cellWidth: place.cell, cellHeight: place.cell * TALL }
    const rows = Math.max(1, Math.floor((place.height - TITLE_HEIGHT - 2 * PAD) / cell.cellHeight))
    const columns = live.columns.get(stream.key)?.now ?? 1
    const x = place.x + (place.width - columns * place.cell) / 2 + stream.slot * place.cell
    const y = place.y + PAD
    const length = Math.max(3, rows * stream.length * 0.8)
    const label = isHot ? [...stream.label] : []
    const spelled = isHot ? Math.ceil(decoded * rows) : 0

    put(stream.kind === 'main' ? agent?.sigil ?? '?' : KIND_MARKS[stream.kind], stream.kind === 'main' ? HEAD : color,
      x, y, cell, strength * (stream.kind === 'main' ? 0.5 + 0.5 * stream.brightness : 0.4 + 0.6 * stream.brightness))

    for (let row = 1; row < rows; row++) {
      const behind = behindDrop(stream.travel - row, length)
      const trail = Math.max(0, 1 - behind / length)
      const letter = row < spelled ? label[row - LABEL_FROM] : undefined
      if (letter !== undefined) {
        // The label stays put while the rain runs through it.
        put(letter, HEAD, x, y + row * cell.cellHeight, cell, strength * (0.72 + 0.28 * trail))
        continue
      }
      const isHead = behind < 1 && stream.velocity > 1 && stream.brightness > 0.45
      // Each character changes every few seconds, at its own moment.
      const turn = Math.floor(live.elapsed / 1400 + noise(stream.seed, row, 4) * 8)
      const glyph = glyphs[Math.floor(noise(stream.seed, row, turn) * glyphs.length)]
      put(glyph, isHead ? HEAD : color, x, y + row * cell.cellHeight, cell,
        (RESTING + trail * 0.92 * stream.brightness) * strength * (isHot ? 1 - 0.6 * decoded : 1))
    }
  }
  ctx.globalAlpha = 1
}
