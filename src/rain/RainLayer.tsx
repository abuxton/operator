import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { useLook } from '../theme/look'
import { drawRain } from './draw'
import { createRain, isLit, markReady, phase as phaseOf, reshapeRain, settle, stepRain, targetAtColumn, type Phase, type RainState, type StreamTarget } from './engine'
import styles from './Rain.module.css'
import { RainStreams } from './RainStreams'
import { RainAgainContext, TargetsContext, type Loaded } from './targets'
import { useRainCanvas } from './useRainCanvas'

const NONE: StreamTarget[] = []
const CELL_HEIGHT = 18

/** Rains over a screen while it loads, then leaves a strip along its top. Give it a new key to load again. */
export function RainLayer({ children }: { children: ReactNode }) {
  const { moving } = useLook()
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [phase, setPhase] = useState<Phase>(moving ? 'falling' : 'settled')
  const targets = loaded?.targets ?? NONE
  const ready = loaded?.ready ?? false
  // With nothing to link to, such as a screen that failed, there is nothing to rain.
  const current = !moving || (ready && !targets.length) ? 'settled' : phase

  // Not ready from the first frame on, because a fall that was ready once goes on to end.
  const again = useCallback(() => {
    setPhase('falling')
    setLoaded((now) => now && { ...now, ready: false })
  }, [])
  // Stays settled if motion is switched on again.
  useEffect(() => { if (current === 'settled') setPhase('settled') }, [current])

  return (
    <div className={styles.layer} data-rain={current}>
      {loaded?.strip && targets.length > 0 && <RainStreams targets={targets} />}
      <div className={styles.screen} data-scroll>
        <TargetsContext.Provider value={setLoaded}>
          <RainAgainContext.Provider value={again}>{children}</RainAgainContext.Provider>
        </TargetsContext.Provider>
      </div>
      {current !== 'settled' && <Fall targets={targets} ready={ready} onPhase={setPhase} />}
    </div>
  )
}

function Fall({ targets, ready, onPhase }: { targets: StreamTarget[]; ready: boolean; onPhase(phase: Phase): void }) {
  const { atlas, rainDensity } = useLook()
  const rain = useRef<RainState | null>(null)
  const grid = useRef({ cellWidth: 1, cellHeight: CELL_HEIGHT })

  const canvas = useRainCanvas(true, (ctx, width, height, dt) => {
    const columns = Math.ceil(width / (15 / rainDensity))
    const shape = { columns, rows: Math.ceil(height / CELL_HEIGHT), targets }
    let state = rain.current ?? createRain({ ...shape, seed: Math.floor(Math.random() * 1e6), mode: 'load' })
    if (state.columns !== columns || state.rows !== shape.rows || state.targets !== targets) state = reshapeRain(state, shape)
    if (ready) state = markReady(state)
    rain.current = state = stepRain(state, dt)
    grid.current.cellWidth = width / columns
    drawRain(ctx, state, atlas, grid.current)
    onPhase(phaseOf(state))
  })

  const skip = () => {
    if (rain.current) rain.current = settle(rain.current)
    onPhase('settled')
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onPhase('settled') }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onPhase])

  const onClick = ({ nativeEvent: { offsetX, offsetY } }: MouseEvent) => {
    const state = rain.current
    const [column, row] = [Math.floor(offsetX / grid.current.cellWidth), Math.floor(offsetY / CELL_HEIGHT)]
    const target = state && isLit(state, column, row) ? targetAtColumn(state, column) : null
    skip()
    target?.activate()
  }

  return <canvas ref={canvas} className={styles.fall} aria-hidden="true" onClick={onClick} />
}
