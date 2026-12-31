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
