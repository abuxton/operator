import { useMemo, useRef } from 'react'
import type { Area, Layout } from '../../core/rain-layout'
import type { StreamGroup } from '../../core/workload'
import { useLook } from '../theme/look'
import { painter } from './draw'
import type { AgentRain } from './draw-live'
import { drawColumn, fillColumns, type FillColumn } from './fill'
import { favouring } from './glyphs'
import { useRainCanvas } from './useRainCanvas'

/** About how many characters a frame draws. The columns take turns, because their rain is slow and there can be thousands. */
const PER_FRAME = 600
const MOST_TURNS = 16

/** Quiet rain where the sessions leave space, or everywhere without any. It sits under the sessions' own canvas. */
export function RainFill({ groups, layout, area, agents, hot, moving, amount, onCost }: {
  groups: StreamGroup[]
  layout: Layout
  area: Area
  agents: Map<string, AgentRain>
  hot: string | null
  moving: boolean
  /** How much of the space it fills. 0 is none. */
  amount: number
  onCost?(ms: number): void
}) {
  const { atlas, rainSpeed, rainDensity } = useLook()
  const columns = useMemo(() => fillColumns(groups, layout, area, { density: rainDensity, amount }), [groups, layout, area, rainDensity, amount])
  const clock = useRef({ elapsed: 0, drift: 0, frame: 0 })
  const last = useRef<{ columns: FillColumn[]; width: number; height: number } | null>(null)

  const canvas = useRainCanvas(moving, (ctx, width, height, dt) => {
    const started = performance.now()
    const now = clock.current
    now.elapsed += dt
    now.drift += (dt / 1000) * rainSpeed
    now.frame++
    const { width: w, height: h } = ctx.canvas
    // Wiping single columns leaves a trace at their edges. Moving rain hides it, but a still picture would change each time.
    if (!moving || last.current?.columns !== columns || last.current.width !== w || last.current.height !== h) {
      ctx.clearRect(0, 0, width, height)
      last.current = { columns, width: w, height: h }
    }

    const characters = columns.reduce((sum, { rows }) => sum + rows, 0)
    const turns = moving ? Math.max(1, Math.min(MOST_TURNS, Math.ceil(characters / PER_FRAME))) : 1
    const put = painter(ctx, atlas)
    // Without any agent's own characters, so it never hints at something.
    // Smaller characters have thinner lines, which look dimmer.
    const thin = Math.sqrt(Math.max(1, amount))
    const glyphs = favouring(undefined, atlas.glyphs)
    for (let i = now.frame % turns; i < columns.length; i += turns) {
      const column = columns[i]
      const { x, y, cellWidth, rows, pitch, key, agent } = column
      // Glow that reaches past its own column would pile up, because only this column is wiped.
      ctx.save()
      ctx.beginPath()
      ctx.rect(x, y, cellWidth, rows * pitch)
      ctx.clip()
      ctx.clearRect(x, y, cellWidth, rows * pitch)
      const color = agents.get(agent ?? '')?.color ?? atlas.color
      drawColumn(put, column, glyphs, color, now.elapsed, now.drift, (!hot ? 1 : key === hot ? 0.5 : 0.35) * thin)
      ctx.restore()
    }
    onCost?.(performance.now() - started)
  }, { keep: true })

  return <canvas ref={canvas} data-fill aria-hidden="true" />
}
