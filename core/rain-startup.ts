/** How long Downpour lasts at start-up: about one fall of the slowest running stream. */
export const CYCLE_MS = 6000
/** How long every session takes to glide into its own monitor. */
export const SETTLE_MS = 1300

export const RAIN_LAYOUTS = ['downpour', 'monitors'] as const
export type RainLayout = (typeof RAIN_LAYOUTS)[number]

export interface Startup {
  /** `layout` is the one to show, or to move towards while settling. */
  state(): { phase: 'downpour' | 'settling' | 'done'; layout: RainLayout }
  /** Only time in which the rain is drawn counts, so a hidden window waits. */
  tick(dtMs: number): void
  dataReady(): void
  /** While on, Downpour stays. */
  hold(on: boolean): void
  /** Ends it at once, in Monitors unless a layout was chosen. */
  skip(layout?: RainLayout): void
}

/** The home screen's opening: Downpour for one cycle, then the move to Monitors. */
export function createStartup({ cycleMs, settleMs, keepDownpour, reducedMotion }: {
  cycleMs: number
  settleMs: number
  keepDownpour: boolean
  reducedMotion: boolean
}): Startup {
  let phase: 'downpour' | 'settling' | 'done' = reducedMotion ? 'done' : 'downpour'
  let layout: RainLayout = reducedMotion ? 'monitors' : 'downpour'
  let elapsed = 0
  let ready = false
  let held = false

  const settleIfDue = () => {
    if (phase !== 'downpour' || !ready || held || elapsed < cycleMs) return
    phase = keepDownpour ? 'done' : 'settling'
    if (!keepDownpour) layout = 'monitors'
    elapsed = 0
  }
  return {
    state: () => ({ phase, layout }),
    tick(dtMs) {
      elapsed += dtMs
      if (phase === 'settling' && elapsed >= settleMs) phase = 'done'
      settleIfDue()
    },
    dataReady() { ready = true; settleIfDue() },
    hold(on) { held = on; settleIfDue() },
    skip(chosen = 'monitors') { phase = 'done'; layout = chosen },
  }
}
