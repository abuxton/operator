import type { ElectronApplication, Page } from '@playwright/test'
import { expect, test } from './app'

const tell = (app: ElectronApplication, event: 'lock-screen' | 'unlock-screen') =>
  app.evaluate(({ powerMonitor }, name) => { powerMonitor.emit(name) }, event)

/** How often the rain was drawn in a third of a second. */
const drawn = (page: Page) => page.evaluate(async () => {
  const { prototype } = CanvasRenderingContext2D
  const { clearRect } = prototype
  let count = 0
  prototype.clearRect = function (...area) { count++; clearRect.apply(this, area) }
  await new Promise((resolve) => setTimeout(resolve, 350))
  prototype.clearRect = clearRect
  return count
})

test('the rain rests while the computer is locked, and falls again after', async ({ launch }) => {
  const { app, page } = await launch({ env: { OPERATOR_DEMO: '1' } })
  await expect.poll(() => drawn(page)).toBeGreaterThan(0)
  await tell(app, 'lock-screen')
  await expect.poll(() => drawn(page)).toBe(0)
  await tell(app, 'unlock-screen')
  await expect.poll(() => drawn(page)).toBeGreaterThan(0)
})

test('a window that loads while the computer is locked rests too, until someone uses it', async ({ launch }) => {
  const { app, page } = await launch({ env: { OPERATOR_DEMO: '1' } })
  await tell(app, 'lock-screen')
  await page.reload()
  await page.locator('[data-rain]').waitFor()
  await expect.poll(() => drawn(page)).toBe(0)
  await page.keyboard.press('Escape')
  await expect.poll(() => drawn(page)).toBeGreaterThan(0)
})
