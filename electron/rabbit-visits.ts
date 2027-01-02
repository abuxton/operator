import type { Session } from '../core/merge'
import { pickRabbitSession, type Visit } from '../core/rabbit'

const MINUTE = 60_000
/** Its first visit is this long after the start, and the others at least this long after the one before. */
export const FIRST_MS = 2 * MINUTE
export const EVERY_MS = 20 * MINUTE
export const STAYS_MS = 10_000
/** How often it looks whether there is somewhere to go. */
export const LOOK_MS = 15_000

export interface RabbitVisits {
  start(): void
  stop(): void
  /** Where it is, if it is anywhere. */
  now(): Visit | null
  /** The person opened a session. */
  opened(key: string): void
  /** The sessions or the settings changed. */
  changed(): void
}

/** Decides for every window together when the rabbit visits a session, so that there is only ever one. */
export function createRabbitVisits({ sessions, enabled, isAway, isShown, onChange, firstMs = FIRST_MS, lookMs = LOOK_MS }: {
  sessions(): Session[]
  /** The setting for surprises. */
  enabled(): boolean
  /** Nobody can see the windows. */
  isAway(): boolean
  /** Whether a window shows this session's rain. */
  isShown(key: string): boolean
  onChange(): void
  firstMs?: number
  lookMs?: number
}): RabbitVisits {
  let visit: Visit | null = null
  let next = 0
  let looking: ReturnType<typeof setInterval> | undefined
  let leaving: ReturnType<typeof setTimeout> | undefined
  const opened = new Map<string, number>()
  const visited = new Set<string>()

  function leave(): void {
    if (!visit) return
    clearTimeout(leaving)
    visit = null
    onChange()
  }

  function look(): void {
    if (visit || Date.now() < next || !enabled() || isAway()) return
    visit = pickRabbitSession(sessions().filter(({ key }) => isShown(key)), { opened, visited, now: Date.now() })
    if (!visit) return
    visited.add(visit.key)
    next = Date.now() + EVERY_MS
    leaving = setTimeout(leave, STAYS_MS)
    onChange()
  }

  return {
    start() {
      next = Date.now() + firstMs
      looking = setInterval(look, lookMs)
    },
    stop() {
      clearInterval(looking)
      clearTimeout(leaving)
    },
    now: () => visit,
    opened(key) {
      opened.set(key, Date.now())
      if (visit?.key === key) leave()
    },
    changed() {
      if (!visit) return
      // Whether it is still a place to go to, as if it hadn't been there yet.
      const still = enabled() && pickRabbitSession(sessions().filter(({ key }) => key === visit!.key), { opened, visited: new Set(), now: Date.now() })
      if (!still) leave()
    },
  }
}
