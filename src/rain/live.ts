// The home screen's rain as data: every session's streams, each falling at its own pace. rain-layout.ts says where.
import type { Layout } from '../../core/rain-layout'
import type { StreamGroup, WorkloadStream } from '../../core/workload'
import { noise } from './engine'

/** What eases towards its target, so that nothing about a stream jumps. */
interface Eased {
  /** Rows per second. */
  velocity: number
  /** 0 to 1, of the rows there are. */
  length: number
  brightness: number
  /** 0 while it isn't there, 1 once it is. */
  shown: number
  /** Its place in its group, counted in streams. */
  slot: number
}

export interface LiveStream extends Eased {
  key: string
  agent: string
  kind: WorkloadStream['kind']
  label: string
  id: string
  seed: number
  /** Rows fallen so far. */
  travel: number
  to: Eased
}

export interface Live {
  /** By session key and stream id. */
  streams: Map<string, LiveStream>
  /** How many streams wide each session is, eased like the rest. */
  columns: Map<string, { now: number; to: number }>
  /** Milliseconds since it began. */
  elapsed: number
}

/** After this long, about two thirds of a change is done. */
const EASE_MS = 280

export const createLive = (): Live => ({ streams: new Map(), columns: new Map(), elapsed: 0 })

const hash = (text: string) => [...text].reduce((sum, char) => (Math.imul(sum, 31) + char.charCodeAt(0)) | 0, 7)

/** Takes in what the sessions do now and which streams there is room for. The changes show as `stepLive` runs. */
export function arrangeLive(live: Live, groups: StreamGroup[], layout: Layout): void {
  const first = !live.streams.size
  const placed = new Map(layout.groups.map((group) => [group.key, group.streamIds]))
  const seen = new Set<string>()

  for (const { key, agent, streams } of groups) {
    const ids = placed.get(key)
    if (!ids?.length) continue
    const columns = live.columns.get(key)
    if (columns) columns.to = ids.length
    else live.columns.set(key, { now: ids.length, to: ids.length })
    const isNew = !columns

    for (const { id, kind, label, speed, length, brightness } of streams) {
      const slot = ids.indexOf(id)
      if (slot < 0) continue
      const name = `${key} ${id}`
      seen.add(name)
      const known = live.streams.get(name)
      const seed = known?.seed ?? hash(name)
      const to = { velocity: speed && 1.6 + speed * (14 + noise(seed, 1) * 8), length, brightness, shown: 1, slot }
      if (known) Object.assign(known, { to, label })
      // A whole session fades in with its place, so only a stream that joins one fades by itself.
      else live.streams.set(name, { ...to, shown: first || isNew ? 1 : 0, key, agent, kind, label, id, seed, travel: noise(seed, 0) * 80, to })
    }
  }
  for (const [name, stream] of live.streams) if (!seen.has(name)) stream.to = { ...stream.to, shown: 0 }
}

/** Moves on by `dtMs`. The streams of the `hot` session stand still. */
export function stepLive(live: Live, dtMs: number, speed: number, hot: string | null): void {
  live.elapsed += dtMs
  const part = 1 - Math.exp(-dtMs / EASE_MS)
  const here = new Set<string>()
  for (const [name, stream] of live.streams) {
    const { to } = stream
    for (const field of ['velocity', 'length', 'brightness', 'shown', 'slot'] as const) stream[field] += (to[field] - stream[field]) * part
    if (!to.shown && stream.shown < 0.01) live.streams.delete(name)
    else here.add(stream.key)
    if (stream.key !== hot) stream.travel += (stream.velocity * speed * dtMs) / 1000
  }
  for (const [key, columns] of live.columns) {
    columns.now += (columns.to - columns.now) * part
    if (!here.has(key)) live.columns.delete(key)
  }
}

/** Finishes every change at once, for when nothing may move. */
export function settleLive(live: Live): void {
  for (const [name, stream] of live.streams) {
    if (stream.to.shown) Object.assign(stream, stream.to)
    else live.streams.delete(name)
  }
  for (const columns of live.columns.values()) columns.now = columns.to
}
