import type { Page } from '@playwright/test'
import { expect, test } from './app'

const rain = (page: Page) => page.locator('[data-rain]')
const color = (page: Page, token: string) =>
  page.evaluate((name) => getComputedStyle(document.documentElement).getPropertyValue(`--op-${name}`), token)
const goTo = (page: Page, label: string) => page.getByRole('navigation').getByRole('button', { name: label, exact: true }).click()

test('a screen loads as rain, then its streams lead to its sections', async ({ launch }) => {
  const { page } = await launch()
  await goTo(page, 'SETTINGS')
  await expect(rain(page)).toHaveAttribute('data-rain', 'falling')
  // The sidebar works during the fall.
  await goTo(page, 'TOKENS')
  await expect(page.getByRole('heading', { name: 'TOKENS' })).toBeVisible()
  await goTo(page, 'SETTINGS')
  await expect(rain(page)).toHaveAttribute('data-rain', 'settled')

  const strip = page.getByRole('toolbar', { name: 'Streams on this screen' })
  await strip.getByRole('button', { name: 'Effects' }).click()
  await expect(page.locator('#effects')).toBeFocused()
  await expect(page.locator('#effects')).toBeInViewport()

  await strip.getByRole('button', { name: 'Colours', exact: true }).focus()
  await page.keyboard.press('ArrowLeft')
  await expect(strip.getByRole('button', { name: 'About' })).toBeFocused()
  await expect(strip.locator('button[tabindex="0"]')).toHaveCount(1)
})

test('Escape and a click end the fall, and changes on a settled screen do not restart it', async ({ launch }) => {
  const { page } = await launch()
  await goTo(page, 'SETTINGS')
  await expect(rain(page)).toHaveAttribute('data-rain', 'falling')
  await page.keyboard.press('Escape')
  await expect(rain(page)).toHaveAttribute('data-rain', 'settled', { timeout: 300 })
  await page.getByRole('button', { name: 'Amber' }).click()
  await expect(rain(page)).toHaveAttribute('data-rain', 'settled')
  await goTo(page, 'TOKENS')
  await page.locator('[data-rain] > canvas').click()
  await expect(rain(page)).toHaveAttribute('data-rain', 'settled', { timeout: 300 })
})

test('leaving mid-fall leaves one frame loop at most', async ({ launch }) => {
  const { page } = await launch()
  for (const label of ['TOKENS', 'SETTINGS', 'ACTIVITY', 'SETTINGS']) await goTo(page, label)
  const perFrame = await page.evaluate(() => new Promise<number>((resolve) => {
    const native = window.requestAnimationFrame
    let calls = 0
    let frames = 0
    window.requestAnimationFrame = (callback) => { calls++; return native.call(window, callback) }
    const count = () => (++frames < 20 ? native.call(window, count) : resolve(calls / frames))
    native.call(window, count)
  }))
  expect(perFrame).toBeGreaterThan(0)
  expect(perFrame).toBeLessThanOrEqual(1.1)
})

test('presets and own colours recolour the window and are remembered', async ({ launch }) => {
  const first = await launch()
  await goTo(first.page, 'SETTINGS')
  await first.page.getByRole('button', { name: 'Amber' }).click()
  expect(await color(first.page, 'accent')).toBe('#ffb000')
  await first.page.getByLabel('Accent').fill('#101010')
  await expect(first.page.getByText('Text uses a lighter or darker shade')).toBeVisible()
  await expect(first.page.getByRole('button', { name: 'Amber' })).toHaveAttribute('aria-pressed', 'false')
  await first.page.getByLabel('Background', { exact: true }).fill('#ffffff')
  await expect.poll(() => color(first.page, 'glow')).toBe('0')
  await expect(first.page.getByLabel('Glow')).toHaveValue('60')
  await first.page.getByRole('button', { name: 'SWITCHBOARD' }).click()
  await first.page.getByLabel('Rain speed').fill('200')
  await first.page.getByLabel('Background rain').fill('0')
  await expect.poll(() => first.page.evaluate(() => window.operator.settings.get()))
    .toMatchObject({ accent: '#101010', background: '#ffffff', rainSpeed: 200, rainFill: 0, glow: 60, rainGlyphs: 'switchboard' })
  await first.app.close()

  const { page } = await launch()
  expect(await color(page, 'bg')).toBe('#ffffff')
})

test('the start-up plays once, ends by itself and can be played again', async ({ launch }) => {
  const { page } = await launch({ boot: true })
  const boot = page.getByRole('status', { name: 'Operator is starting' })
  await expect(boot).toBeHidden({ timeout: 4000 })
  await expect(page.getByRole('heading', { name: 'RAIN' })).toBeVisible()
  await page.reload()
  await expect(rain(page)).toBeVisible()
  await expect(boot).toBeHidden()
  await goTo(page, 'SETTINGS')
  await page.getByRole('button', { name: 'PLAY THE START-UP AGAIN' }).click()
  await expect(boot).toBeVisible()
  await page.keyboard.press('x')
  await expect(boot).toBeHidden()
  await expect(page.getByRole('heading', { name: 'RAIN' })).toBeVisible()
})

test('nothing moves with less motion, or with the rain off', async ({ launch }) => {
  const { page } = await launch()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await goTo(page, 'SETTINGS')
  expect(await rain(page).getAttribute('data-rain')).toBe('settled')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.getByLabel('Falling rain').uncheck()
  await goTo(page, 'TOKENS')
  expect(await rain(page).getAttribute('data-rain')).toBe('settled')
})

test('less motion skips the start-up when asked for again, and ends one that is playing', async ({ launch }) => {
  const { page } = await launch()
  await page.getByRole('navigation').getByRole('button', { name: 'SETTINGS' }).click()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('button', { name: 'PLAY THE START-UP AGAIN' }).click()
  await expect(page.getByRole('heading', { name: 'RAIN' })).toBeAttached()

  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.getByRole('navigation').getByRole('button', { name: 'SETTINGS' }).click()
  await page.getByRole('button', { name: 'PLAY THE START-UP AGAIN' }).click()
  await expect(page.getByRole('status', { name: 'Operator is starting' })).toBeVisible()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.getByRole('heading', { name: 'RAIN' })).toBeAttached()
})
