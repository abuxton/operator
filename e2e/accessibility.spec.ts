import type { Page } from '@playwright/test'
import { expect, resize, test } from './app'
import { scan } from './scan'

// What docs/accessibility.md says that Operator does. VoiceOver itself can't be driven from here.

const SCREENS = ['RAIN', 'SESSIONS', 'TOKENS', 'ACTIVITY', 'SKILLS', 'PLUGINS', 'SETTINGS']
const demo = { env: { OPERATOR_DEMO: '1' } }
const mode = (page: Page) => page.evaluate(() => document.documentElement.dataset.accessible)
const goTo = async (page: Page, label: string) => {
  await page.getByRole('navigation', { name: 'Screens' }).getByRole('button', { name: label, exact: true }).click()
  await expect(page.locator('[data-rain]')).toHaveAttribute('data-rain', 'settled')
}
const settings = (page: Page) => page.evaluate(() => window.operator.settings.get())
/** Everything that a screen reader is told without going there. */
const said = (page: Page) => page.locator('[aria-live="polite"]').allTextContents().then((all) => all.join(' '))

test('accessible mode follows the computer, or the person', async ({ launch }) => {
  const { page } = await launch(demo)
  await goTo(page, 'SETTINGS')
  const choices = page.getByRole('group', { name: 'Accessible mode' })
  expect(await mode(page)).toBe('off')
  await page.emulateMedia({ contrast: 'more' })
  await expect.poll(() => mode(page)).toBe('on')
  await expect(page.getByText('It is on. Your computer asks for more contrast.')).toBeVisible()
  await choices.getByRole('button', { name: 'OFF' }).click()
  await expect.poll(() => mode(page)).toBe('off')
  await page.emulateMedia({ contrast: 'no-preference' })
  await choices.getByRole('button', { name: 'ON', exact: true }).click()
  await expect.poll(() => mode(page)).toBe('on')
  expect(await page.evaluate(() => document.documentElement.dataset.scanlines)).toBe('off')
  // The person's own settings wait for it to be off.
  await expect.poll(() => settings(page)).toMatchObject({ accessible: 'on', rain: true, scanlines: true, glow: 60 })
  await expect(page.getByLabel('Falling rain')).toBeChecked()
})

const drawn = (page: Page) => page.evaluate(() => [...document.querySelectorAll('canvas')].map((canvas) => canvas.toDataURL()).join())
const layout = (page: Page) => page.locator('[data-layout]')

test('in accessible mode the rain falls once each time it opens, and then stands still', async ({ launch }) => {
  const { page } = await launch({ ...demo, config: { accessible: 'on' } })
  await expect(layout(page)).toHaveAttribute('data-layout', 'monitors', { timeout: 15_000 })
  await goTo(page, 'SESSIONS')
  await goTo(page, 'RAIN')
  await expect(layout(page)).toHaveAttribute('data-layout', 'downpour')
  const before = await drawn(page)
  await page.waitForTimeout(400)
  expect(await drawn(page)).not.toBe(before)
  await expect(layout(page)).toHaveAttribute('data-layout', 'monitors', { timeout: 15_000 })
})

test('in accessible mode Escape leaves Monitors as it is, and RAIN still falls once the next time', async ({ launch }) => {
  const { page } = await launch({ ...demo, config: { accessible: 'on' } })
  await expect(layout(page)).toHaveAttribute('data-layout', 'monitors', { timeout: 15_000 })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  await expect(layout(page)).toHaveAttribute('data-layout', 'monitors')
  await goTo(page, 'SESSIONS')
  await goTo(page, 'RAIN')
  await expect(layout(page)).toHaveAttribute('data-layout', 'downpour')
  await expect(layout(page)).toHaveAttribute('data-layout', 'monitors', { timeout: 15_000 })
})

test('in accessible mode no rain falls with less motion, or with falling rain switched off', async ({ launch }) => {
  const { page } = await launch({ ...demo, config: { accessible: 'on' } })
  await goTo(page, 'SETTINGS')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await goTo(page, 'RAIN')
  await expect(layout(page)).toHaveAttribute('data-layout', 'monitors', { timeout: 1000 })
  // What is there is drawn first, which takes a slow computer a moment.
  await expect(async () => {
    const before = await drawn(page)
    await page.waitForTimeout(400)
    expect(await drawn(page)).toBe(before)
  }).toPass({ timeout: 10_000 })
  await goTo(page, 'SETTINGS')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.getByLabel('Falling rain').uncheck()
  await goTo(page, 'RAIN')
  await expect(layout(page)).toHaveAttribute('data-layout', 'monitors', { timeout: 1000 })
})

test('in accessible mode everything comes to rest, and the start-up is skipped', async ({ launch }) => {
  const { page } = await launch({ ...demo, boot: true, config: { accessible: 'on' } })
  await expect(page.getByRole('status', { name: 'Operator is starting' })).toHaveCount(0)
  await expect(page.locator('[data-layout="monitors"]')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('toolbar', { name: 'Sessions' }).getByRole('button').first()).toBeAttached()
  await expect(async () => {
    const before = await drawn(page)
    await page.waitForTimeout(400)
    expect(await drawn(page)).toBe(before)
  }).toPass()
  await goTo(page, 'SETTINGS')
  await page.getByRole('button', { name: 'PLAY THE START-UP AGAIN' }).click()
  await expect(page.getByRole('heading', { name: 'RAIN' })).toBeAttached()
})

test('in accessible mode a day is a large enough target, and the figures are beside the charts', async ({ launch }) => {
  const { page } = await launch({ ...demo, config: { accessible: 'on' } })
  await goTo(page, 'ACTIVITY')
  const day = await page.getByRole('group', { name: 'Sessions per day' }).getByRole('button').first().evaluate((button) => {
    const { width, height } = button.getBoundingClientRect()
    return Math.min(width, height)
  })
  expect(day).toBeGreaterThanOrEqual(24)
  await expect(page.locator('#hours')).toContainText(/\d\d:00 \d/)
  await goTo(page, 'TOKENS')
  await expect(page.locator('#days table')).toBeVisible()
  await expect(page.getByRole('application', { name: /^Tokens per day/ })).toBeVisible()
})

test('screen readers hear of a waiting session, another screen and what a search found', async ({ launch }) => {
  const { page } = await launch(demo)
  await expect.poll(() => said(page)).toContain('is waiting for you.')
  await page.getByRole('button', { name: 'HELP', exact: true }).focus()
  await page.keyboard.press('2')
  await expect.poll(() => said(page)).toContain('SESSIONS opened.')
  // The sidebar stays, so the focus does too.
  await expect(page.getByRole('button', { name: 'HELP', exact: true })).toBeFocused()
  await page.getByRole('searchbox', { name: 'Search' }).fill('login')
  await expect.poll(() => said(page)).toMatch(/\d+ of 24 sessions match\./)
  // What had the focus goes with its screen.
  await page.locator('[data-list] li button').first().focus()
  await page.keyboard.press('3')
  await expect(page.getByRole('main')).toBeFocused()
})

test('the keyboard goes back to the button that asked a question', async ({ launch }) => {
  const { page } = await launch(demo)
  await goTo(page, 'SESSIONS')
  await page.locator('[data-list] li button').first().click()
  await page.getByRole('button', { name: 'PIN', exact: true }).click()
  await goTo(page, 'SETTINGS')
  const clear = page.locator('#kept-notes').getByRole('button', { name: 'CLEAR' })
  await clear.click()
  await expect(page.getByRole('dialog').getByRole('button', { name: 'CANCEL' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(clear).toBeFocused()
  const reset = page.getByRole('button', { name: 'RESET EVERYTHING' })
  await reset.click()
  await page.getByRole('group', { name: 'Reset everything' }).getByRole('button', { name: 'CANCEL' }).click()
  await expect(reset).toBeFocused()
})

test('Escape hides the label of an icon that is pointed at or focused', async ({ launch }) => {
  const launched = await launch()
  const { page } = launched
  await resize(launched, 700)
  await page.keyboard.press('Tab')
  const button = page.getByRole('navigation').getByRole('button', { name: 'SESSIONS' })
  await button.focus()
  const label = button.getByText('SESSIONS')
  await expect(label).toHaveCSS('opacity', '1')
  await page.keyboard.press('Escape')
  await expect(label).toHaveCSS('opacity', '0')
  await page.keyboard.press('Shift+Tab')
  await button.focus()
  await expect(label).toHaveCSS('opacity', '1')
})

for (const config of [{ scale: 2 }, { scale: 2, accessible: 'on' }]) {
  test(`text at twice its size fits without scrolling sideways, ${config.accessible ? 'in accessible mode' : 'as usual'}`, async ({ launch }) => {
    const launched = await launch({ ...demo, config })
    const { page } = launched
    // 640 points across at twice the size leaves 320 CSS pixels, which is what WCAG 1.4.10 asks for.
    await launched.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(640, 750))
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(320)
    // Windows draws the characters of a bar with a font in which they are this much wider.
    await page.addStyleTag({ content: '[data-scroll] i { letter-spacing: 0.37em }' })
    for (const screen of SCREENS) {
      await goTo(page, screen)
      await expect(page.getByText(/^(Counting tokens|Counting days|Looking for sessions|Looking for skills)…$/)).toHaveCount(0)
      await expect.poll(() => page.locator('[data-scroll]').evaluate((element) => element.scrollWidth - element.clientWidth), screen).toBeLessThanOrEqual(0)
    }
  })
}

for (const config of [{}, { accessible: 'on' }]) {
  test(`a scan finds nothing wrong on any screen, ${config.accessible ? 'in accessible mode' : 'as usual'}`, async ({ launch }) => {
    const { page } = await launch({ ...demo, config })
    const check = async (where: string) => expect.soft(await scan(page), where).toEqual([])
    await check('RAIN')
    await page.keyboard.press('?')
    await check('the help')
    await page.keyboard.press('Escape')
    await page.keyboard.press('m')
    await page.waitForTimeout(500)
    await check('the other layout of RAIN')
    for (const screen of SCREENS.slice(1)) {
      await goTo(page, screen)
      await check(screen)
      if (screen === 'SESSIONS') {
        await page.locator('[data-list] li button').first().click()
        await check('an open session')
      }
      if (screen === 'SKILLS') {
        await page.getByRole('button', { name: /^chart-maker/ }).first().click()
        await expect(page.getByRole('button', { name: 'MARK REVIEWED' })).toBeVisible()
        await check('an open skill')
      }
      if (screen === 'PLUGINS') {
        await page.getByRole('button', { name: /^DETAILS/ }).first().click()
        await check("an agent's page")
      }
    }
  })
}
