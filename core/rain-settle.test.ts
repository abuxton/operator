import { expect, it } from 'vitest'
import { createSettleTimer } from './rain-settle'

/** Runs in frames of 100 ms, and says after how many seconds it was time, or null. */
const run = (timer: ReturnType<typeof createSettleTimer>, seconds: number, waiting = false) => {
  for (let at = 100; at <= seconds * 1000; at += 100) if (timer.tick(100, waiting)) return at / 1000
  return null
}

it('is time once the rain has fallen for as long as was asked', () => {
  expect(run(createSettleTimer(6), 20)).toBe(6)
  expect(run(createSettleTimer(30), 60)).toBe(30)
})

it('starts over after waiting for data, or for someone who is reading a session', () => {
  const timer = createSettleTimer(6)
  expect(run(timer, 5)).toBeNull()
  expect(run(timer, 20, true)).toBeNull()
  expect(run(timer, 20)).toBe(6)
})
