import type { Page } from '@playwright/test'
import { expect, resize, test } from './app'

const demo = { env: { OPERATOR_DEMO: '1' } }
const screens = ['RAIN', 'SESSIONS', 'TOKENS', 'ACTIVITY', 'SKILLS', 'PLUGINS', 'SETTINGS']
const focus = (page: Page) => page.locator(':focus')
const row = (page: Page, n: number) => page.getByRole('list', { name: 'Sessions' }).getByRole('button').nth(n)
const scrolled = (page: Page) => page.locator('main [data-scroll]').evaluate((element) => element.scrollTop)
async function open(page: Page, name: string) {
  await page.keyboard.press(String(screens.indexOf(name) + 1))
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  await page.locator('[data-rain="settled"]').waitFor()
}

test('the arrows go through the sessions, Enter opens one, and Escape goes back and then lets go', async ({ launch }) => {
  const launched = await launch(demo)
  const { page } = launched
  await resize(launched, 1300)
  await open(page, 'SESSIONS')
  await expect(row(page, 2)).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 0)).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 1)).toBeFocused()

  await page.keyboard.press('Enter')
  const detail = page.locator('main aside')
  await expect(detail).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(detail.locator(':focus')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(detail).toHaveCount(0)
  await expect(row(page, 1)).toBeFocused()

  await page.keyboard.press('Escape')
  await expect(row(page, 1)).not.toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect.poll(() => scrolled(page)).toBeGreaterThan(0)
  await expect(page.locator('main button:focus')).toHaveCount(0)

  await page.keyboard.press('2')
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 0)).toBeFocused()
})

test('an arrow pressed while a screen still loads as rain ends the rain and goes on the screen', async ({ launch }) => {
  const launched = await launch(demo)
  const { page } = launched
  await resize(launched, 1300)
  await open(page, 'SESSIONS')
  await expect(row(page, 0)).toBeVisible()
  await page.keyboard.press('7')
  await expect(page.locator('[data-rain="falling"][data-ready="true"]')).toBeAttached()
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('[data-rain="settled"]')).toBeAttached({ timeout: 300 })
  await expect(page.locator('main button:focus')).toHaveCount(1)
})

test('a mouse click lets go of the arrows, and Tab takes them up again', async ({ launch }) => {
  const launched = await launch(demo)
  const { page } = launched
  await resize(launched, 1300)
  await page.getByRole('navigation', { name: 'Screens' }).getByRole('button', { name: 'SETTINGS' }).click()
  await page.locator('[data-rain="settled"]').waitFor()
  // Opened by mouse, the screen still starts with itself and not with the sidebar.
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('main button:focus')).toHaveCount(1)
  await page.evaluate(() => {
    const log: string[] = (window as never as { log: string[] }).log = []
    for (const type of ['pointerdown', 'click', 'keydown', 'keyup', 'scroll', 'focusin', 'blur', 'focus', 'resize']) window.addEventListener(type, (e) => { setTimeout(() => log.push(`${Math.round(performance.now())} ${type} ${e.target instanceof Element ? e.target.tagName + '.' + e.target.className : 'window'} ${e.defaultPrevented} ${document.querySelector('main [data-scroll]')?.scrollTop}`)) }, true)
  })
  await page.getByRole('heading', { level: 1 }).click()
  const before = await scrolled(page)
  await page.keyboard.press('ArrowDown')
  const say = (what: string) => page.evaluate((what) => {
    const s = document.querySelector('main [data-scroll]')!, e = document.activeElement!
    return `STUCK ${what} ${JSON.stringify([s.scrollTop, s.scrollHeight, s.clientHeight, e.tagName, e.id, e.textContent?.slice(0, 20), document.hasFocus(), document.visibilityState, document.querySelector('[data-rain]')?.outerHTML.slice(0, 120), (window as never as { log: string[] }).log])}`
  }, what)
  const moved = await expect.poll(() => scrolled(page), { timeout: 6000 }).toBeGreaterThan(before).then(() => true, () => false)
  if (!moved) {
    console.log(await say('first'))
    await page.keyboard.press('ArrowDown')
    await page.waitForTimeout(1500)
    console.log(await say('second press'))
  }
  expect(moved).toBe(true)
  await expect(page.locator('main button:focus')).toHaveCount(0)
  await page.keyboard.press('Tab')
  const at = await focus(page).elementHandle()
  await page.keyboard.press('ArrowDown')
  expect(await focus(page).evaluate((now, then) => now === then, at)).toBe(false)
})

test('left at the edge goes to the sidebar, and right comes back', async ({ launch }) => {
  const launched = await launch(demo)
  const { page } = launched
  await resize(launched, 1300)
  await open(page, 'PLUGINS')
  await page.keyboard.press('ArrowDown')
  const first = await focus(page).getAttribute('id')
  expect(first).toMatch(/^open-/)
  await page.keyboard.press('ArrowLeft')
  const nav = page.getByRole('navigation', { name: 'Screens' })
  await expect(nav.getByRole('button', { name: 'PLUGINS' })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator(`#${first}`)).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'SETTINGS' })).toBeVisible()
})

test('fields keep their arrow keys, and up and down lead out of one the arrows led to', async ({ launch }) => {
  const launched = await launch(demo)
  const { page } = launched
  await resize(launched, 1300)
  await open(page, 'SESSIONS')
  const search = page.getByRole('searchbox')
  // By Tab or by mouse, they are as anywhere.
  await search.fill('a')
  await page.keyboard.press('ArrowDown')
  await expect(search).toBeFocused()
  await search.fill('')
  const list = page.getByRole('combobox').first()
  await list.focus()
  await page.keyboard.press('ArrowDown')
  await expect(list).toBeFocused()

  // A list takes digits, so this screen is opened by its button.
  await page.getByRole('navigation', { name: 'Screens' }).getByRole('button', { name: 'SETTINGS' }).click()
  await page.locator('#effects').waitFor()
  await page.locator('[data-rain="settled"]').waitFor()
  const slider = page.getByRole('slider').first()
  const value = await slider.inputValue()
  for (let i = 0; i < 80 && !await slider.evaluate((element) => element === document.activeElement); i++) await page.keyboard.press('ArrowDown')
  await expect(slider).toBeFocused()
  await expect(slider).toHaveValue(value)
  await page.keyboard.press('ArrowLeft')
  await expect(slider).not.toHaveValue(value)
  await page.keyboard.press('ArrowRight')
  await expect(slider).toHaveValue(value)
  await page.keyboard.press('ArrowDown')
  await expect(slider).not.toBeFocused()
  await expect(slider).toHaveValue(value)
})

test('in Monitors, up and down go to the tile above and below, and then to the parts of the session', async ({ launch }) => {
  const launched = await launch(demo)
  const { page } = launched
  await resize(launched, 1300)
  await page.locator('[data-rain="settled"]').waitFor()
  await page.keyboard.press('m')
  await page.locator('[data-layout="monitors"][data-gliding="false"]').waitFor()
  const box = async () => (await focus(page).boundingBox())!
  await page.keyboard.press('ArrowRight')
  const first = await box()
  await page.keyboard.press('ArrowDown')
  const second = await box()
  expect(second.y).toBeGreaterThan(first.y)
  expect(Math.abs(second.x - first.x)).toBeLessThan(second.width)
  await page.keyboard.press('ArrowUp')
  expect((await box()).y).toBe(first.y)
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowDown')
  const parts = page.locator('[data-parts] button')
  await expect(parts.first()).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(parts.nth(1)).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(page.getByRole('toolbar', { name: 'Sessions', exact: true }).locator(':focus')).toHaveCount(1)
})

test('the help says how the arrows work on a screen', async ({ launch }) => {
  const { page } = await launch(demo)
  await open(page, 'TOKENS')
  await page.keyboard.press('?')
  await expect(page.getByRole('complementary', { name: /^HELP/ })).toContainText('Let go of the arrows')
})
