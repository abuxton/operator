import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { FRAMES_MS, GLIDE_MS, ONE_FALL_MS } from './rain-settle'

it('stops within the 5 seconds of WCAG 2.2.2', () => {
  expect(readFileSync('src/rain/RainWall.module.css', 'utf8')).toContain(`.session { transition: opacity ${FRAMES_MS / 1000}s; }`)
  expect(ONE_FALL_MS + GLIDE_MS + FRAMES_MS).toBeLessThan(5000)
})
