import type { Page } from '@playwright/test'
import { expect, intoDownpour, test } from './app'

const demo = { env: { OPERATOR_DEMO: '1' } }
const full = (page: Page) => page.locator('[data-full="falling"]')
const layout = (page: Page) => page.locator('[data-layout]')
const settled = (page: Page) => page.locator('[data-rain="settled"]').waitFor()

test('the full page of rain falls until it is pressed, and Escape goes back up a level at a time', async ({ launch }) => {
  const { page } = await launch(demo)
  await settled(page)
  await expect(full(page)).toBeVisible()
  await expect(layout(page)).toHaveCount(0)
  // It rains over the panel below the sessions too.
  await expect(page.getByText('RUNNING')).toHaveCount(0)
  const [rain, main] = await Promise.all([full(page).boundingBox(), page.locator('main').boundingBox()])
  expect(rain).toEqual(main)

  // Pointing at it isn't enough.
  await page.mouse.move(rain!.x + 300, rain!.y + 200, { steps: 4 })
  await page.waitForTimeout(1500)
  await expect(full(page)).toBeVisible()
  const picture = () => full(page).locator('canvas').first().evaluate((canvas) => (canvas as HTMLCanvasElement).toDataURL())
  const before = await picture()
  await expect.poll(picture).not.toBe(before)

  await page.mouse.click(rain!.x + 300, rain!.y + 200)
  await expect(layout(page)).toHaveAttribute('data-layout', 'downpour')
  await expect(page.locator('[data-full]')).toHaveCount(0)
  await expect(page.getByText('RUNNING')).toBeVisible()
  await page.mouse.click(rain!.x + 300, rain!.y + 200)
  await expect(layout(page)).toHaveAttribute('data-layout', 'monitors')

  await page.keyboard.press('Escape')
  await expect(layout(page)).toHaveAttribute('data-layout', 'downpour')
  await page.keyboard.press('Escape')
  await expect(full(page)).toBeVisible()
  await expect(layout(page)).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(full(page)).toBeVisible()
  // Nobody came by keyboard, so there is no frame around the rain.
  await expect(full(page).getByRole('button')).not.toBeFocused()
})

test('Enter and the arrows open it at the first session, and the keyboard is back on the rain after Escape', async ({ launch }) => {
  const { page } = await launch(demo)
  await settled(page)
  for (const key of ['Enter', 'ArrowRight', 'ArrowDown']) {
    await page.keyboard.press(key)
    await expect(page.locator(':focus')).toHaveAttribute('data-stream', 'main')
    await expect(layout(page)).toHaveAttribute('data-layout', 'downpour')
    await page.keyboard.press('Escape')
    await expect(full(page).getByRole('button')).toBeFocused()
  }
})

test('it says that a session waits, and r goes there', async ({ launch }) => {
  const { page } = await launch(demo)
  await settled(page)
  await expect(full(page).getByRole('button', { name: /1 WAITS FOR YOU/ })).toBeVisible()
  await expect(full(page).locator('canvas')).toHaveCount(2)
  await page.keyboard.press('r')
  await expect(page.locator(':focus')).toHaveAttribute('aria-label', /waiting for you/)
})

test('it holds while another screen is open, and the help can bring it back', async ({ launch }) => {
  const { page } = await launch(demo)
  await settled(page)
  await intoDownpour(page)
  await page.keyboard.press('2')
  await page.keyboard.press('1')
  await expect(layout(page)).toHaveAttribute('data-layout', 'downpour')
  await page.keyboard.press('h')
  await page.getByRole('button', { name: 'FULL RAIN' }).click()
  await expect(full(page)).toBeVisible()
  await page.keyboard.press('2')
  await page.keyboard.press('1')
  await expect(full(page)).toBeVisible()
})

test('it settles into Monitors by itself when that is the setting', async ({ launch }) => {
  const { page } = await launch({ ...demo, config: { rainSettles: true, rainSettleAfter: 3 } })
  await settled(page)
  await expect(full(page)).toBeVisible()
  await expect(layout(page)).toHaveAttribute('data-layout', 'monitors', { timeout: 20_000 })
})

test('where nothing may move there is no full page of rain', async ({ launch }) => {
  const { page } = await launch({ ...demo, config: { rain: false } })
  await expect(layout(page)).toHaveAttribute('data-layout', 'monitors')
  await page.keyboard.press('Escape')
  await page.keyboard.press('h')
  await expect(page.getByRole('button', { name: 'DOWNPOUR' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'FULL RAIN' })).toHaveCount(0)
  await expect(page.locator('[data-full]')).toHaveCount(0)
})
