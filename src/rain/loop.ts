type Frame = (dtMs: number) => void

const frames = new Set<Frame>()
const FRAME_MS = 1000 / 30
const LONGEST_MS = 1000
let handle = 0
let last = 0
let resting = false

function tick(now: number): void {
  handle = requestAnimationFrame(tick)
  // A little early is close enough: on a 60 Hz display this keeps to every second frame.
  if (now - last < FRAME_MS - 3) return
  // A slow computer drops frames, and doesn't slow down time. After a longer pause, such as a hidden window, carry on from where it was.
  const dt = Math.min(LONGEST_MS, now - last)
  last = now
  for (const frame of [...frames]) frame(dt)
}

function start(): void {
  if (resting || !frames.size) return
  last = performance.now()
  handle = requestAnimationFrame(tick)
}

/** Holds everything that moves where it is, until it may go on. */
export function restFrames(rest: boolean): void {
  if (rest === resting) return
  resting = rest
  if (rest) cancelAnimationFrame(handle)
  else start()
}

/** Whether everything holds still now, because the computer is locked. */
export const isResting = (): boolean => resting

/** Runs `frame` up to 30 times a second. Everything that moves shares this one loop, which stops when nothing does. */
export function onFrame(frame: Frame): () => void {
  frames.add(frame)
  if (frames.size === 1) start()
  return () => {
    frames.delete(frame)
    if (!frames.size) cancelAnimationFrame(handle)
  }
}
