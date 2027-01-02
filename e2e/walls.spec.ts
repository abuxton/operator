import type { Page } from '@playwright/test'
import { expect, intoDownpour, test } from './app'

// CI has one screen, so this adds a pretend one beside it. A wall on it is a small window.
const demo = { env: { OPERATOR_DEMO: '1', OPERATOR_EXTRA_SCREEN: '1' } }
const keys = (page: Page) => page.locator('[data-layout] button[data-stream="main"]')
  .evaluateAll((buttons) => buttons.map((button) => button.getAttribute('data-key')!))

test('a wall takes a share of the sessions, opens them in the main window, and gives them back', async ({ launch }) => {
  const { app, page } = await launch(demo)
  await intoDownpour(page)
  await expect.poll(() => keys(page).then(({ length }) => length)).toBeGreaterThan(10)
  const alone = await keys(page)

  await page.keyboard.press('h')
  const [wall] = await Promise.all([app.waitForEvent('window'), page.getByRole('button', { name: 'ALL SCREENS' }).click()])
  await intoDownpour(wall)
  await expect.poll(() => keys(wall).then(({ length }) => length)).toBeGreaterThan(3)
  await expect(page.getByText(/\d+ ON THIS SCREEN/)).toBeVisible()
  await expect.poll(async () => [...await keys(page), ...await keys(wall)].sort()).toEqual([...alone].sort())
  // Only rain, without the sidebar.
  await expect(wall.getByRole('navigation')).toHaveCount(0)

  // A colour chosen in the main window shows on the wall.
  await page.evaluate(() => window.operator.settings.set({ accent: '#ffb000', background: '#0d0800' }))
  await expect.poll(() => wall.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--op-accent'))).toBe('#ffb000')

  const button = wall.locator('button[data-stream="main"]').first()
  const name = (await button.getAttribute('aria-label'))!.split(',')[0]
  // The first click lays out this screen in blocks, and the main window's rain falls on.
  await button.click({ position: { x: 4, y: 4 } })
  await expect(wall.locator('[data-layout="monitors"][data-gliding="false"]')).toBeVisible()
  await expect(page.locator('[data-layout]')).toHaveAttribute('data-layout', 'downpour')
  await wall.getByRole('button', { name }).first().click({ position: { x: 4, y: 4 } })
  await expect(page.getByRole('complementary', { name, exact: true })).toBeVisible()

  // Looking at another screen leaves the wall as it was.
  const before = await keys(wall)
  await page.getByRole('navigation').getByRole('button', { name: 'RAIN' }).click()
  await expect.poll(() => keys(page).then(({ length }) => length)).toBeGreaterThan(3)
  expect(await keys(wall)).toEqual(before)

  await wall.keyboard.press('Escape')
  await expect(wall.locator('[data-layout]')).toHaveAttribute('data-layout', 'downpour')
  await wall.keyboard.press('Escape')
  await expect(wall.locator('[data-full="falling"]')).toBeVisible()
  await Promise.all([wall.waitForEvent('close'), wall.keyboard.press('Escape').catch(() => undefined)])
  await expect.poll(async () => (await keys(page)).sort()).toEqual([...alone].sort())
})

test('walls are back at the next launch, in the rain', async ({ launch }) => {
  const first = await launch(demo)
  await first.page.keyboard.press('h')
  await Promise.all([first.app.waitForEvent('window'), first.page.getByRole('button', { name: 'ALL SCREENS' }).click()])
  await expect.poll(() => first.page.evaluate(() => window.operator.settings.get().then(({ walls }) => walls.length))).toBeGreaterThan(0)
  await first.app.close()

  const { app } = await launch({ ...demo, boot: true })
  await expect.poll(() => app.windows().length).toBe(2)
  const wall = app.windows().find((window) => window.url().includes('wall='))!
  await expect(wall.locator('[data-full="falling"]')).toBeVisible()
})
