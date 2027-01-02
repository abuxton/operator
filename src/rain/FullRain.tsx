import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { SessionLink } from '../../core/api'
import { TITLE_HEIGHT, type Area, type Layout } from '../../core/rain-layout'
import type { StreamGroup } from '../../core/workload'
import { Visit } from '../eggs/Visit'
import type { AgentLook } from '../shell/usePlugins'
import { useLook } from '../theme/look'
import { HEAD, painter, putIcon } from './draw'
import { hash, noise } from './engine'
import { drawFull, fallFull, fullColumns, patchOf, type FullGrid } from './full'
import styles from './FullRain.module.css'
import { favouring } from './glyphs'
import { RABBIT } from './icons'
import { rabbitAt } from './rabbit'
import { useAbout } from './useAbout'
import { useRainCanvas } from './useRainCanvas'

/** How long it takes to clear. FullRain.module.css has the same. */
const CLEAR_MS = 500

/** Rain over everything in the positioned element around it, until somebody presses it. `shown` going off clears it away. */
export function FullRain({ shown, groups, agents, takeFocus, onOpen, onFollow, onCost }: {
  shown: boolean
  groups: StreamGroup[]
  agents: Map<string, AgentLook>
  /** The keyboard was in what this covers. */
  takeFocus: boolean
  onOpen(byKeyboard: boolean): void
  /** Opens the session that the rabbit visits. */
  onFollow(link: SessionLink): void
  /** What a frame cost to draw, in milliseconds. */
  onCost?(ms: number): void
}) {
  const { moving, rainDensity } = useLook()
  const [there, setThere] = useState(shown)
  useEffect(() => {
    if (shown) return setThere(true)
    const timer = setTimeout(() => setThere(false), moving ? CLEAR_MS : 0)
    return () => clearTimeout(timer)
  }, [shown, moving])

  const button = useRef<HTMLButtonElement>(null)
  const focusIt = useRef(takeFocus)
  focusIt.current = takeFocus
  useLayoutEffect(() => { if (shown && focusIt.current) button.current?.focus() }, [shown])

  const [area, setArea] = useState<Area>({ width: 0, height: 0 })
  const grid = useMemo(() => fullColumns(groups, area, rainDensity), [groups, area, rainDensity])
  const about = useAbout(groups, agents)
  const places = useMemo(() => visitPlaces(groups, area), [groups, area])

  if (!shown && !there) return null
  const waiting = groups.filter((group) => group.waiting).map(({ key }) => key)
  return (
    <div className={styles.full} data-full={shown ? 'falling' : 'clearing'}>
      <Columns grid={grid} agents={agents} area={area} onArea={setArea} onCost={onCost} />
      {waiting.length > 0 && <Rabbits waiting={waiting} grid={grid} />}
      {shown && (
        <button ref={button} onClick={({ detail }) => onOpen(!detail)}>
          <span>SHOW THE SESSIONS{waiting.length > 0 && ` · ${waiting.length} ${waiting.length === 1 ? 'WAITS' : 'WAIT'} FOR YOU`}</span>
        </button>
      )}
      {shown && <Visit layout={places} about={about} moving={moving} onFollow={onFollow} />}
    </div>
  )
}

/** Where a rabbit would visit each session. They have no places of their own here, so it is somewhere along the lower half, above the words. */
const visitPlaces = (groups: StreamGroup[], { width, height }: Area): Layout => ({
  hiddenSessions: 0,
  groups: groups.map(({ key }) => ({
    key, x: noise(hash(key), 2) * width, y: height / 2, width: 0, height: height * (0.1 + 0.25 * noise(hash(key), 3)) + TITLE_HEIGHT,
    cell: 0, frame: false, form: 'title', streamIds: [], opacity: 1,
  })),
})

function Columns({ grid, agents, area, onArea, onCost }: { grid: FullGrid; agents: Map<string, AgentLook>; area: Area; onArea(area: Area): void; onCost?(ms: number): void }) {
  const { atlas, rainSpeed } = useLook()
  const now = useRef({ fallen: [] as number[], elapsed: 0, pixels: '', atlas, across: 0 })

  const canvas = useRainCanvas(true, (ctx, width, height, dt) => {
    if (width !== area.width || height !== area.height) return onArea({ width, height })
    const started = performance.now()
    const state = now.current
    state.elapsed += dt
    // A canvas of another size is empty, and another look is in other colours.
    const pixels = `${ctx.canvas.width} ${ctx.canvas.height}`
    if (state.pixels !== pixels || state.atlas !== atlas || state.across !== grid.columns.length) {
      ctx.clearRect(0, 0, width, height)
      Object.assign(state, { fallen: [], pixels, atlas, across: grid.columns.length })
    }
    const put = painter(ctx, atlas)
    for (const i of fallFull(grid.columns, state.fallen, dt, rainSpeed)) {
      const column = grid.columns[i]
      const agent = agents.get(column.agent ?? '')
      // Glow that reaches past its own column would pile up, because only this column is wiped.
      ctx.save()
      ctx.beginPath()
      ctx.rect(column.x, 0, grid.cellWidth, height)
      ctx.clip()
      ctx.clearRect(column.x, 0, grid.cellWidth, height)
      drawFull(put, column, grid, favouring(agent?.glyphs, atlas.glyphs), agent?.color ?? atlas.color, state.fallen[i], state.elapsed)
      ctx.restore()
    }
    onCost?.(performance.now() - started)
  }, { keep: true })
  return <canvas ref={canvas} aria-hidden="true" />
}

/** The white rabbit of each session that waits, as small as in Downpour: it hops down through the session's own columns. */
function Rabbits({ waiting, grid }: { waiting: string[]; grid: FullGrid }) {
  const { atlas } = useLook()
  const elapsed = useRef(0)
  const canvas = useRainCanvas(true, (ctx, _width, _height, dt) => {
    elapsed.current += dt
    const { cellWidth, cellHeight } = grid
    waiting.forEach((key, i) => {
      const patch = patchOf(grid, key)
      // One is on its way from the start. The others set off later.
      const hop = patch && rabbitAt(elapsed.current / 1000 + 1 + (i ? noise(hash(key), 0) * 20 : 0), patch.count, grid.rows)
      if (!hop) return
      const [x, y] = [(patch.from + hop.column) * cellWidth, hop.row * cellHeight]
      // The rain makes room for it.
      ctx.globalAlpha = 1
      ctx.fillStyle = atlas.background
      ctx.beginPath()
      ctx.ellipse(x + cellWidth / 2, y + cellHeight / 2, cellWidth, cellHeight, 0, 0, 2 * Math.PI)
      ctx.fill()
      putIcon(ctx, atlas, RABBIT, HEAD, x, y, { cellWidth, cellHeight }, 1, { size: 1.4, flip: hop.left, tilt: hop.inAir ? (hop.left ? -0.25 : 0.25) : 0 })
    })
  })
  return <canvas ref={canvas} aria-hidden="true" />
}
