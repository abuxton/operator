import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { onFrame, restFrames } from './loop'

let waiting: Map<number, (now: number) => void>
let now = 0

/** The screen's next moment to draw. */
function draw(ms = 40): void {
  now += ms
  const due = [...waiting.values()]
  waiting.clear()
  due.forEach((run) => run(now))
}

beforeEach(() => {
  let id = 0
  waiting = new Map()
  vi.stubGlobal('requestAnimationFrame', (run: (now: number) => void) => { waiting.set(++id, run); return id })
  vi.stubGlobal('cancelAnimationFrame', (handle: number) => waiting.delete(handle))
  vi.spyOn(performance, 'now').mockImplementation(() => now)
})
afterEach(() => {
  restFrames(false)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('asks for no frames while resting, then carries on from where it was', () => {
  const frame = vi.fn()
  const stop = onFrame(frame)
  draw()
  expect(frame).toHaveBeenCalledTimes(1)
  restFrames(true)
  expect(waiting.size).toBe(0)
  now += 60_000
  restFrames(false)
  draw()
  expect(frame).toHaveBeenCalledTimes(2)
  expect(frame).toHaveBeenLastCalledWith(40)
  stop()
  expect(waiting.size).toBe(0)
})

test('a slow computer drops frames, and time goes on as fast', () => {
  const frame = vi.fn()
  const stop = onFrame(frame)
  draw(700)
  expect(frame).toHaveBeenLastCalledWith(700)
  // As when the window was hidden.
  draw(60_000)
  expect(frame).toHaveBeenLastCalledWith(1000)
  stop()
})

test('what starts to move while resting waits too', () => {
  restFrames(true)
  const stop = onFrame(vi.fn())
  expect(waiting.size).toBe(0)
  restFrames(false)
  expect(waiting.size).toBe(1)
  stop()
})

test('asks once for each frame, however often it is told', () => {
  const stop = onFrame(vi.fn())
  restFrames(false)
  restFrames(false)
  expect(waiting.size).toBe(1)
  stop()
  restFrames(true)
  restFrames(false)
  expect(waiting.size).toBe(0)
})
