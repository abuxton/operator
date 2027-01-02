import { useEffect, useRef, type MouseEvent } from 'react'
import { useLook } from '../theme/look'
import { drawRain } from './draw'
import { createRain, isLit, markReady, phase as phaseOf, reshapeRain, settle, stepRain, targetAtColumn, type Phase, type RainState, type StreamTarget } from './engine'
import styles from './Rain.module.css'
import { useRainCanvas } from './useRainCanvas'

const CELL_HEIGHT = 18

/** Rain over what it is in, until that is ready. Show it only while `useLook().moving`. */
export function Fall({ targets, ready, onPhase }: { targets: StreamTarget[]; ready: boolean; onPhase(phase: Phase): void }) {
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
    // An arrow goes somewhere on the screen, which then has to be seen. Before the screen is ready it has nowhere to go.
    const onKeyDown = ({ key }: KeyboardEvent) => { if (key === 'Escape' || (ready && key.startsWith('Arrow'))) onPhase('settled') }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onPhase, ready])

  const onClick = ({ nativeEvent: { offsetX, offsetY } }: MouseEvent) => {
    const state = rain.current
    const [column, row] = [Math.floor(offsetX / grid.current.cellWidth), Math.floor(offsetY / CELL_HEIGHT)]
    const target = state && isLit(state, column, row) ? targetAtColumn(state, column) : null
    skip()
    target?.activate()
  }

  return <canvas ref={canvas} className={styles.fall} aria-hidden="true" onClick={onClick} />
}
