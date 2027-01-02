import type { Page } from '@playwright/test'
import { expect, intoDownpour, resize, test } from './app'

// The demo has one session that was done 12 minutes ago, and one that waits.
const demo = { env: { OPERATOR_DEMO: '1', OPERATOR_RABBIT_SOON: '1' } }
const rabbit = (page: Page) => page.getByRole('button', { name: /^DONE 1\d MIN AGO: follow the rabbit to / })
const inside = async (page: Page) => {
  const [mine, wall] = await Promise.all([rabbit(page).boundingBox(), page.locator('[data-layout], [data-full="falling"]').boundingBox()])
  return mine!.x >= wall!.x && mine!.y >= wall!.y && mine!.x + mine!.width <= wall!.x + wall!.width && mine!.y + mine!.height <= wall!.y + wall!.height
}

test('the rabbit visits a session that is done, says why, and leads to it', async ({ launch }) => {
  const { page } = await launch(demo)
  await expect(rabbit(page)).toHaveText(/DONE 1\d MIN AGO/)
  expect(await inside(page)).toBe(true)
  // Once it has hopped there, its box holds all of its words, on the full page of rain and over the sessions.
  const fits = () => rabbit(page).evaluate((button) => {
    const words = document.createRange()
    words.selectNodeContents(button)
    const [box, text] = [button.getBoundingClientRect(), words.getBoundingClientRect()]
    return text.width > 100 && text.left >= box.left && text.right <= box.right
  })
  await expect(page.locator('[data-full="falling"]')).toBeVisible()
  await expect.poll(fits).toBe(true)
  // White is for a session that waits, so this one never is.
  expect(await rabbit(page).locator('b').evaluate((mark) => getComputedStyle(mark).color)).not.toBe('rgb(255, 255, 255)')
  const title = (await rabbit(page).getAttribute('aria-label'))!.replace(/^.*: follow the rabbit to /, '')
  // `r` still goes to the one that waits.
  await page.keyboard.press('r')
  await expect(page.locator(':focus')).toHaveAttribute('aria-label', /waiting for you/)
  await expect.poll(fits).toBe(true)
  await rabbit(page).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('complementary', { name: title, exact: true })).toBeVisible()
  await page.getByRole('navigation').getByRole('button', { name: 'RAIN' }).click()
  await page.locator('[data-layout]').waitFor()
  await expect(rabbit(page)).toHaveCount(0)
})

test('it goes by itself, but not while the keyboard is on it', async ({ launch }) => {
  const { page } = await launch(demo)
  await rabbit(page).focus()
  await expect.poll(() => page.evaluate(() => window.operator.rabbit.visit()), { timeout: 15_000 }).toBeNull()
  await expect(rabbit(page)).toBeFocused()
  await rabbit(page).blur()
  await expect(rabbit(page)).toHaveCount(0)
})

test('with surprises off there is no visit, and the session that waits is as it was', async ({ launch }) => {
  const { page } = await launch({ ...demo, config: { surprises: false } })
  await intoDownpour(page)
  await page.locator('button[aria-label*="waiting for you"]').first().waitFor()
  await page.waitForTimeout(2500)
  await expect(rabbit(page)).toHaveCount(0)
})

test('in accessible mode it only stands there, in a small window too', async ({ launch }) => {
  const { app, page } = await launch({ ...demo, config: { accessible: 'on' } })
  await resize({ app, page }, 640)
  await rabbit(page).waitFor()
  expect(await page.evaluate(() => document.querySelector('[data-visit]')!.getAnimations({ subtree: true }).length)).toBe(0)
  await expect.poll(() => inside(page)).toBe(true)
})

test('with two screens there is one rabbit, where the session is', async ({ launch }) => {
  const { app, page } = await launch({ env: { ...demo.env, OPERATOR_EXTRA_SCREEN: '1' }, config: { surprises: false } })
  await page.keyboard.press('h')
  const [wall] = await Promise.all([app.waitForEvent('window'), page.getByRole('button', { name: 'ALL SCREENS' }).click()])
  await intoDownpour(page)
  await intoDownpour(wall)
  await page.evaluate(() => window.operator.settings.set({ surprises: true }))
  const counts = () => Promise.all([page, wall].map((each) => rabbit(each).count()))
  await expect.poll(async () => (await counts()).reduce((a, b) => a + b)).toBe(1)
  const [there] = (await counts())[0] ? [page] : [wall]
  const { key } = (await page.evaluate(() => window.operator.rabbit.visit()))!
  await expect(there.locator(`button[data-stream="main"][data-key="${key}"]`)).toHaveCount(1)
})
