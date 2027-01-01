import type { Page } from '@playwright/test'
import { expect, resize, test } from './app'

const LABELS = ['RAIN', 'SESSIONS', 'TOKENS', 'ACTIVITY', 'SKILLS', 'PLUGINS', 'SETTINGS']
const modifier = process.platform === 'darwin' ? 'Meta' : 'Control'

for (const width of [480, 700, 1200]) {
  test(`reaches every screen at ${width} px wide`, async ({ launch }) => {
    // Screens that say where they looked have to fit a long folder name.
    const long = `/no-sessions/${'longname'.repeat(15)}`
    const launched = await launch({ env: { CLAUDE_CONFIG_DIR: long, COPILOT_HOME: long } })
    const { page } = launched
    await resize(launched, width)
    for (const label of LABELS) {
      const item = page.getByRole('navigation').getByRole('button', { name: label, exact: true })
      await item.click()
      await expect(item).toHaveAttribute('aria-current', 'page')
      await expect(page.getByRole('heading', { name: label, exact: true })).toBeVisible()
      const overflow = await page.evaluate(() =>
        [document.documentElement, document.querySelector('main')!, document.querySelector('[data-scroll]')!].map((el) => el.scrollWidth - el.clientWidth))
      expect(overflow, label).toEqual([0, 0, 0])
    }
  })
}

test('a narrow window fits before the version is known', async ({ launch }) => {
  const launched = await launch()
  const { page } = launched
  await resize(launched, 480)
  const version = page.getByRole('navigation').getByRole('button', { name: /^Version / })
  await expect(version).toBeVisible()
  await version.evaluate((tag) => tag.remove())
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
})

test('the window appears with the start-up in it', async ({ launch }) => {
  const { app, page } = await launch({ boot: true })
  await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())).toBe(true)
  await expect(page.getByRole('status', { name: 'Operator is starting' })).toBeVisible()
})

test('reaches every screen by keyboard', async ({ launch }) => {
  const { page } = await launch()
  for (const [index, label] of [...LABELS.entries()].reverse()) {
    await page.keyboard.press(`${modifier}+Digit${index + 1}`)
    await expect(page.getByRole('heading', { name: label, exact: true })).toBeVisible()
  }
})

test('text size changes text but not the art, and is remembered', async ({ launch }) => {
  const first = await launch()
  const size = (page: Page, selector: string) => page.locator(selector).first().evaluate((element) => getComputedStyle(element).fontSize)
  await first.page.getByRole('navigation').getByRole('button', { name: 'SETTINGS' }).click()
  const art = await size(first.page, 'pre')
  for (let i = 0; i < 5; i++) await first.page.getByRole('button', { name: 'Increase text size' }).click()
  await expect(first.page.getByRole('button', { name: 'Increase text size' })).toBeDisabled()
  expect(await size(first.page, 'body')).toBe('20px')
  expect(await size(first.page, 'pre')).toBe(art)
  await expect.poll(() => first.page.evaluate(() => window.operator.settings.get())).toMatchObject({ fontSize: 20 })
  await first.app.close()
  expect(await size((await launch()).page, 'body')).toBe('20px')
})

test('remembers density and scale after a restart', async ({ launch }) => {
  const first = await launch()
  await first.page.getByRole('navigation').getByRole('button', { name: 'SETTINGS' }).click()
  await first.page.getByRole('button', { name: 'compact' }).click()
  await first.page.getByRole('button', { name: 'Larger' }).click()
  await expect(first.page.getByText('105%')).toBeVisible()
  // Shown at once and saved behind it, so closing straight away could be too soon.
  await expect.poll(() => first.page.evaluate(() => window.operator.settings.get())).toMatchObject({ density: 'compact', scale: 1.05 })
  await first.app.close()

  const { app, page } = await launch()
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact')
  await page.getByRole('navigation').getByRole('button', { name: 'SETTINGS' }).click()
  await expect(page.getByRole('button', { name: 'compact' })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].webContents.getZoomFactor())).toBeCloseTo(1.05)
})

test('a screen that fails leaves the others working', async ({ launch }) => {
  const { app, page } = await launch()
  // The Settings screen's own code is a separate file, so failing to load it makes that screen throw.
  await app.evaluate(({ session }) => session.defaultSession.webRequest.onBeforeRequest(
    (request, done) => done({ cancel: /Settings-.*\.js$/.test(request.url) })))
  await page.getByRole('navigation').getByRole('button', { name: 'SETTINGS' }).click()
  await expect(page.getByRole('alert')).toContainText('SETTINGS STOPPED WORKING')
  await page.getByRole('navigation').getByRole('button', { name: 'TOKENS' }).click()
  await expect(page.getByRole('heading', { name: 'TOKENS' })).toBeVisible()
})
