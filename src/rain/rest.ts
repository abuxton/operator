import { restFrames } from './loop'

/** Stops all movement while the computer is locked, which a page can't tell by itself. */
export async function restWhileAway(): Promise<void> {
  const { operator } = window
  const look = async () => restFrames(await operator.window.isAway())
  operator.on('away.changed', () => void look())
  // Whatever was said, someone who uses the window is there to see it. The focus alone can come behind the lock.
  for (const use of ['pointermove', 'pointerdown', 'keydown']) {
    window.addEventListener(use, () => restFrames(false), { capture: true, passive: true })
  }
  await look()
}
