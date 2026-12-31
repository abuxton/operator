import { useRef, useState, type KeyboardEvent } from 'react'
import { useLook } from '../theme/look'
import { drawRain } from './draw'
import { createRain, reshapeRain, stepRain, visibleTargets, type RainState, type StreamTarget } from './engine'
import styles from './Rain.module.css'
import { useRainCanvas } from './useRainCanvas'

const STRIP_ROWS = 4
/** Characters in the full-window rain are bigger, and this much taller than wide. */
const LIVE = { width: 20, tall: 1.16 }
const STEP: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

/**
 * Rain that stays: a slow strip along the top of a screen, or a live window of it. A real button lies
 * over each target's streams, so they work by pointer, keyboard and screen reader.
 */
export function RainStreams({ targets, mode }: { targets: StreamTarget[]; mode: 'strip' | 'live' }) {
  const { atlas, moving, rainSpeed, rainDensity } = useLook()
  const [columns, setColumns] = useState(60)
  const [hot, setHot] = useState<string | null>(null)
  const [tabStop, setTabStop] = useState(0)
  const rain = useRef<RainState | null>(null)
  const toolbar = useRef<HTMLDivElement>(null)
  const shown = visibleTargets(targets, columns)

  const canvas = useRainCanvas(moving, (ctx, width, height, dt) => {
    const fitting = Math.max(1, Math.floor(width / ((mode === 'strip' ? 15 : LIVE.width) / rainDensity)))
    if (fitting !== columns) setColumns(fitting)
    const cellWidth = width / fitting
    const cellHeight = mode === 'strip' ? height / STRIP_ROWS : cellWidth * LIVE.tall
    const shape = { columns: fitting, rows: Math.ceil(height / cellHeight), targets }
    const now = rain.current
    if (!now) rain.current = createRain({ ...shape, seed: 1, mode })
    else if (now.columns !== fitting || now.rows !== shape.rows || now.targets !== targets) rain.current = reshapeRain(now, shape)
    rain.current = stepRain(rain.current!, dt, rainSpeed)
    drawRain(ctx, rain.current, atlas, { cellWidth, cellHeight }, hot)
  })

  const onKeyDown = (event: KeyboardEvent) => {
    const step = STEP[event.key]
    if (!step) return
    event.preventDefault()
    const next = (Math.min(tabStop, shown.length - 1) + step + shown.length) % shown.length
    setTabStop(next)
    ;(toolbar.current!.children[next] as HTMLElement).focus()
  }

  return (
    <div className={mode === 'strip' ? styles.strip : styles.live}>
      <canvas ref={canvas} aria-hidden="true" />
      <div ref={toolbar} className={styles.streams} role="toolbar" aria-label="Streams on this screen"
        onKeyDown={onKeyDown} onPointerLeave={() => setHot(null)} onBlur={() => setHot(null)}>
        {shown.map((target, index) => (
          <button key={target.id} tabIndex={index === Math.min(tabStop, shown.length - 1) ? 0 : -1}
            onPointerEnter={() => setHot(target.id)}
            onFocus={() => { setHot(target.id); setTabStop(index) }}
            onClick={() => target.activate()}>
            <span>{target.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
