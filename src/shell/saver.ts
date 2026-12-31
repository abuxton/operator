/**
 * Saves changes one at a time and joins those that arrive meanwhile, so dragging a colour or a slider
 * doesn't queue up a write for every step. Each call settles with the save that included it.
 */
export function createSaver<Patch extends object>(save: (patch: Patch) => Promise<unknown>): (patch: Patch) => Promise<void> {
  let running: Promise<unknown> = Promise.resolve()
  let waiting: { patch: Patch; saved: Promise<void> } | null = null
  return (patch) => {
    if (waiting) {
      Object.assign(waiting.patch, patch)
      return waiting.saved
    }
    const batch = { ...patch }
    const saved = running.then(async () => {
      waiting = null
      await save(batch)
    })
    waiting = { patch: batch, saved }
    running = saved.catch(() => undefined)
    return saved
  }
}
