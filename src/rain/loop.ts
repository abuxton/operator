type Frame = (dtMs: number) => void

const frames = new Set<Frame>()
const FRAME_MS = 1000 / 30
let handle = 0
let last = 0

function tick(now: number): void {
  handle = requestAnimationFrame(tick)
  // A little early is close enough: on a 60 Hz display this keeps to every second frame.
  if (now - last < FRAME_MS - 3) return
  // After a pause, such as a hidden window, carry on from where it was.
  const dt = Math.min(100, now - last)
  last = now
  for (const frame of [...frames]) frame(dt)
}

/** Runs `frame` up to 30 times a second. Everything that moves shares this one loop, which stops when nothing does. */
export function onFrame(frame: Frame): () => void {
  frames.add(frame)
  if (frames.size === 1) {
    last = performance.now()
    handle = requestAnimationFrame(tick)
  }
  return () => {
    frames.delete(frame)
    if (!frames.size) cancelAnimationFrame(handle)
  }
}
