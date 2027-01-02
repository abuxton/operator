/** Counts how long the rain has fallen with nobody reading it, for when it should settle into Monitors by itself. */
export function createSettleTimer(seconds: number): {
  /** Whether it's time. Only frames that are drawn count, so a hidden window waits. `waiting` starts the count over. */
  tick(dtMs: number, waiting: boolean): boolean
} {
  let elapsed = 0
  return {
    tick(dtMs, waiting) {
      elapsed = waiting ? 0 : elapsed + dtMs
      return elapsed >= seconds * 1000
    },
  }
}

/** How long every session takes to glide to its place in the other layout. */
export const GLIDE_MS = 1300
/** How long the frames and titles then take to appear. RainWall.module.css has the same. */
export const FRAMES_MS = 300
/** How long it rains before that. All three together stay under the 5 seconds that WCAG 2.2.2 allows without a way to stop it. */
export const ONE_FALL_MS = 3200
