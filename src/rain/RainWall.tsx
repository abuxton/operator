import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import type { SessionLink } from '../../core/api'
import { nextSpot } from '../../core/arrows'
import { blend, EMPTY_LAYOUT, layoutDownpour, layoutMonitors, sameLayout, TITLE_HEIGHT, type Area, type Layout, type Placed, type RainLayout } from '../../core/rain-layout'
import { GLIDE_MS } from '../../core/rain-settle'
import { sessionLink, type StreamGroup, type WorkloadStream } from '../../core/workload'
import { Visit } from '../eggs/Visit'
import { AgentMark } from '../shell/AgentMark'
import { useKeys } from '../shell/useKeys'
import type { AgentLook } from '../shell/usePlugins'
import { useLook } from '../theme/look'
import { drawLive } from './draw-live'
import { arrangeLive, createLive, settleLive, stepLive } from './live'
import { mixColumns } from './order'
import { RABBIT } from './icons'
import { RainFill } from './RainFill'
import styles from './RainWall.module.css'
import { isPointing } from './useLetGo'
import type { OneFall } from './useOneFall'
import { mainOf, useAbout } from './useAbout'
import { useRainCanvas } from './useRainCanvas'

/** A stream that is being decoded. */
export interface PickedStream { key: string; stream: string }

/** Where the keyboard goes once the sessions are there. */
export type Start = 'first' | 'waiting'

const RESIZE_MS = 250
const DECODE_MS = 450
/** How much later the last session sets off than the first, when the whole layout changes. */
const STAGGER = 0.5

const KIND: Record<WorkloadStream['kind'], string> = { main: 'conversation', where: 'where it runs', state: 'state', doing: 'what it’s doing', context: 'how full its context is' }

interface Props {
  groups: StreamGroup[]
  agents: Map<string, AgentLook>
  layout: RainLayout
  /** Where the one fall of accessible mode is. */
  oneFall?: OneFall
  start?: Start
  picked: PickedStream | null
  onPick(pick: PickedStream | null): void
  onOpen(link: SessionLink): void
  /** Asks for Monitors, where a click opens a session. */
  onExpand(): void
  /** How many sessions there was no room for. */
  onHidden?(count: number): void
  /** What a frame cost to draw, in milliseconds. */
  onCost?(ms: number): void
}

/** The sessions as rain, with a real button over every stream. It fills the element around it. */
export function RainWall({ groups, agents, layout: mode, oneFall = 'still', start, picked, onPick, onOpen, onExpand, onHidden, onCost }: Props) {
  const look = useLook()
  const { accessible, atlas, rainSpeed, rainDensity, mixed } = look
  const fallsOnce = oneFall === 'falling' || oneFall === 'landing'
  const moving = look.moving || fallsOnce
  const fill = look.oneFall && fallsOnce && mode === 'downpour' ? look.oneFall.rainFill : look.rainFill
  const [area, setArea] = useState<Area>({ width: 0, height: 0 })
  const stage = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const measure = () => setArea({ width: stage.current!.clientWidth, height: stage.current!.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(stage.current!)
    return () => observer.disconnect()
  }, [])

  const target = useMemo(
    () => {
      const layout = (mode === 'monitors' ? layoutMonitors : layoutDownpour)(groups, area, rainDensity)
      return mixed ? mixColumns(layout) : layout
    },
    [mode, groups, area, rainDensity, mixed],
  )
  const [gliding, setGliding] = useState(false)
  const live = useRef(createLive())
  const move = useRef({ from: EMPTY_LAYOUT, to: EMPTY_LAYOUT, shown: EMPTY_LAYOUT, mode, elapsed: 0, lasts: 0 })
  const decoded = useRef(0)
  const hot = picked && target.groups.some(({ key }) => key === picked.key) ? picked.key : null

  // Before the canvas draws, so a new layout never shows in the old place.
  useLayoutEffect(() => {
    const now = move.current
    arrangeLive(live.current, groups, target)
    if (sameLayout(now.to, target)) return
    const first = !now.to.groups.length
    const lasts = first || !moving ? 0 : now.mode === mode ? RESIZE_MS : GLIDE_MS
    // A slide that interrupts the glide to another layout takes over what was left of it.
    const left = now.lasts === GLIDE_MS ? now.lasts - now.elapsed : 0
    move.current = { from: now.shown, to: target, shown: lasts ? now.shown : target, mode, elapsed: 0, lasts: Math.max(lasts, lasts && left) }
    setGliding(lasts === GLIDE_MS || (left > 0 && lasts > 0))
  }, [target, groups, mode, moving])
  useLayoutEffect(() => { decoded.current = 0 }, [hot])
  useEffect(() => onHidden?.(target.hiddenSessions), [target, onHidden])

  // While the sessions glide to another layout, the filler fades where it was. It comes back once they have landed.
  const [filled, setFilled] = useState<{ layout: Layout; amount: number } | null>(null)
  useEffect(() => {
    const { lasts, elapsed } = move.current
    if (lasts <= RESIZE_MS || elapsed >= lasts) setFilled({ layout: target, amount: fill })
  }, [target, gliding, fill])
  const fillCost = useRef(0)

  const about = useAbout(groups, agents)
  const waiting = useMemo(() => groups.filter((group) => group.waiting).map(({ key }) => key), [groups])

  const canvas = useRainCanvas(moving, (ctx, _width, _height, dt) => {
    const started = performance.now()
    const now = move.current
    if (moving) {
      stepLive(live.current, dt, rainSpeed)
      now.elapsed = Math.min(now.lasts, now.elapsed + dt)
      decoded.current = Math.min(1, decoded.current + dt / DECODE_MS)
    } else {
      settleLive(live.current)
      now.elapsed = now.lasts
      decoded.current = 1
    }
    const done = now.elapsed >= now.lasts
    now.shown = done ? now.to : blend(now.from, now.to, now.elapsed / now.lasts, now.lasts > RESIZE_MS ? STAGGER : 0)
    if (done && gliding) setGliding(false)
    drawLive(ctx, live.current, now.shown, atlas, agents, hot, decoded.current, moving ? waiting : [], accessible)
    onCost?.(performance.now() - started + fillCost.current)
  })

  return (
    <div ref={stage} className={styles.wall} data-layout={mode} data-gliding={gliding}>
      {filled && <RainFill groups={groups} {...filled} moving={moving} area={area} agents={agents} hot={hot} onCost={(ms) => { fillCost.current = ms }} />}
      <canvas ref={canvas} aria-hidden="true" />
      <Visit layout={target} about={about} moving={look.moving} onFollow={onOpen} />
      <Sessions mode={mode} layout={target} groups={groups} agents={agents} start={start} picked={picked} onPick={onPick} onPress={mode === 'downpour' ? onExpand : onOpen} />
    </div>
  )
}

type SessionsProps = Omit<Props, 'layout' | 'oneFall' | 'onOpen' | 'onExpand' | 'onHidden' | 'onCost'> & { mode: RainLayout; layout: Layout; onPress(link: SessionLink): void }

const NOTE_MS = 3000

/** The buttons over the rain. Left and right go from session to session, from anywhere in the window. Up and down go through one's streams as they stand on the screen, and in Monitors to the session above or below. */
function Sessions({ mode, layout, groups, agents, start, picked, onPick, onPress }: SessionsProps) {
  const root = useRef<HTMLDivElement>(null)
  const [tabStop, setTabStop] = useState<PickedStream | null>(null)
  /** The session that was decoded, and by what kind of pointer, when a press began. */
  const press = useRef<{ touch: boolean; decoded?: string }>({ touch: false })
  const byKey = useMemo(() => new Map(groups.map((group) => [group.key, group])), [groups])
  const shown = layout.groups.flatMap((place) => {
    const group = byKey.get(place.key)
    if (!group) return []
    const streams = place.form === 'title' ? group.streams.slice(0, 1) : group.streams.filter(({ id }) => place.streamIds.includes(id))
    return [{ place, group, streams }]
  })

  const stopAt = shown.find(({ group }) => group.key === tabStop?.key) ?? shown[0]
  const stop: PickedStream | null = stopAt
    ? { key: stopAt.group.key, stream: stopAt.streams.find(({ id }) => id === tabStop?.stream)?.id ?? mainOf(stopAt.streams).id }
    : null

  // When the focused stream goes, the keyboard stays with its session.
  const focused = useRef<HTMLElement | null>(null)
  useEffect(() => { if (focused.current && !focused.current.isConnected && stop) focusOn(stop) })
  const focusOn = ({ key, stream }: PickedStream) =>
    root.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"][data-stream="${CSS.escape(stream)}"]`)?.focus()

  /** Why a jump to a waiting session went nowhere. */
  const [note, setNote] = useState<{ text: string } | null>(null)
  useEffect(() => {
    if (!note) return
    const end = setTimeout(() => setNote(null), NOTE_MS)
    return () => clearTimeout(end)
  }, [note])

  /** The session the arrow keys go on from, and whether the person is already at it. */
  const from = (picked && shown.some(({ group }) => group.key === picked.key) ? picked : stop)
  const isThere = () => from === picked || Boolean(root.current?.contains(document.activeElement))
  const at = shown.findIndex(({ group }) => group.key === from?.key)
  /** In Monitors, the session in the row above or below that stands nearest to where the keyboard is. */
  const beyond = (by: number) => {
    const spot = ({ place: { x, y, width, height } }: (typeof shown)[number]) => ({ box: { left: x, top: y, right: x + width, bottom: y + height }, pane: null })
    return shown[nextSpot(spot(shown[at]), shown.map(spot), by > 0 ? 'down' : 'up')]
  }
  const toRabbit = () => {
    const waiting = (isThere() ? [...shown.slice(at + 1), ...shown.slice(0, at + 1)] : shown).find(({ group }) => group.waiting)
    setNote(waiting ? null : { text: groups.some((group) => group.waiting) ? 'The session that waits doesn’t fit here. It is in SESSIONS.' : 'No session here is waiting for you.' })
    if (waiting) focusOn({ key: waiting.group.key, stream: mainOf(waiting.streams).id })
  }
  const starting = useRef(start)
  useEffect(() => {
    if (!starting.current || !shown.length) return
    if (starting.current === 'waiting') toRabbit()
    else if (stop) focusOn(stop)
    starting.current = undefined
  })

  useKeys({
    sessions: ({ by = 0 }, event) => {
      if (!from) return
      event.preventDefault()
      // The buttons for the parts of a session, below the rain.
      const parts = [...((event.target as Element).closest?.('[data-parts]')?.querySelectorAll('button') ?? [])]
      if (parts.length) return parts[(parts.indexOf(event.target as HTMLButtonElement) + by + parts.length) % parts.length].focus()
      // The first press shows where the keyboard is.
      if (!isThere()) return focusOn(from)
      const { group, streams } = shown[(at + by + shown.length) % shown.length]
      focusOn({ key: group.key, stream: mainOf(streams).id })
    },
    columns: ({ by = 0 }, event) => {
      // There they scroll.
      if (!from || (event.target as Element).closest?.('[data-arrows]')) return
      event.preventDefault()
      if ((event.target as Element).closest?.('[data-parts]')) return by < 0 ? focusOn(from) : undefined
      if (!isThere()) return focusOn(from)
      if (mode === 'monitors') {
        const next = beyond(by)
        if (next) focusOn({ key: next.group.key, stream: mainOf(next.streams).id })
        else if (by > 0) document.querySelector<HTMLElement>('[data-parts] button')?.focus()
        return
      }
      const { place: { streamIds }, group, streams } = shown[at]
      // A session that is only a title has no other stream to go to.
      const next = streamIds[(streamIds.indexOf(from.stream) + by + streamIds.length) % streamIds.length] ?? mainOf(streams).id
      focusOn({ key: group.key, stream: next })
    },
    rabbit: toRabbit,
  })

  const click = (event: MouseEvent, group: StreamGroup, stream: WorkloadStream) => {
    // The first tap decodes a session and the second goes on. A key press reports no clicks.
    const { touch, decoded } = press.current
    // The second half of a double click, by which time another session may be under the pointer.
    if (!touch && event.detail > 1) return
    onPick({ key: group.key, stream: stream.id })
    if (!event.detail || !touch || decoded === group.key) onPress(sessionLink(group, stream))
  }

  return (
    <>
      <p className={styles.note} role="status">{note?.text}</p>
      <div ref={root} className={styles.sessions} role="toolbar" aria-label="Sessions"
        onPointerDown={(event) => { press.current = { touch: event.pointerType !== 'mouse', decoded: picked?.key } }}
        onClick={(event) => { if (event.target === root.current && event.detail < 2) onPick(null) }}
        onPointerMove={(event) => { if (picked && isPointing(event) && event.target === root.current) onPick(null) }}>
        {shown.map(({ place, group, streams }) => (
          <div key={group.key} className={styles.session} role="group" aria-label={mainOf(group.streams).label} data-form={place.form} data-frame={place.frame}
            data-picked={picked?.key === group.key} data-status={group.status}
            style={{ left: place.x, top: place.y, width: place.width, height: place.height, '--agent': agents.get(group.agent)?.color } as React.CSSProperties}>
            {streams.map((stream) => (
              <button key={stream.id} data-key={group.key} data-stream={stream.id} data-picked={picked?.key === group.key && picked.stream === stream.id}
                className={stream.kind === 'main' ? styles.main : styles.stream}
                style={stream.kind === 'main' ? undefined : streamPlace(place, stream.id)}
                tabIndex={stop?.key === group.key && stop.stream === stream.id ? 0 : -1}
                aria-label={stream.kind === 'main'
                  ? [stream.label, agents.get(group.agent)?.name, group.status, group.stale && 'stale', group.waiting && 'waiting for you'].filter(Boolean).join(', ')
                  : `${stream.label}, ${KIND[stream.kind]}`}
                onPointerMove={(event) => {
                  if (isPointing(event) && !(picked?.key === group.key && picked.stream === stream.id)) onPick({ key: group.key, stream: stream.id })
                }}
                onFocus={(event) => {
                  focused.current = event.currentTarget
                  setTabStop({ key: group.key, stream: stream.id })
                  if (event.target.matches(':focus-visible')) onPick({ key: group.key, stream: stream.id })
                }}
                onBlur={(event) => { if (event.currentTarget.isConnected) focused.current = null }}
                onClick={(event) => click(event, group, stream)}>
                {stream.kind === 'main' && (
                  <span aria-hidden="true">{place.form === 'title' && group.waiting && <i className={styles.waits}>{RABBIT}</i>}<b><AgentMark {...agents.get(group.agent)} /></b> {stream.label}{group.stale && ' (STALE)'}</span>
                )}
              </button>
            ))}
          </div>
        ))}
      </div>
    </>
  )
}

const streamPlace = ({ width, cell, streamIds }: Placed, id: string): React.CSSProperties =>
  ({ left: (width - cell * streamIds.length) / 2 + streamIds.indexOf(id) * cell, width: cell, bottom: TITLE_HEIGHT })
