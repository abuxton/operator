import type { Page } from '@playwright/test'
import { toGroups } from '../core/workload'
import { expect, resize, test } from './app'

const demo = { env: { OPERATOR_DEMO: '1' } }
const rain = (page: Page) => page.getByRole('toolbar', { name: 'Sessions' })
const layout = (page: Page) => page.locator('[data-layout]')
const landed = (page: Page) => expect(page.locator('[data-layout="monitors"][data-gliding="false"]')).toBeVisible()
const decoded = (page: Page) => page.getByRole('complementary', { name: 'Decoded session' })
const goTo = (page: Page, label: string) => page.getByRole('navigation').getByRole('button', { name: label, exact: true }).click()

/** Just inside a session's top left corner, clear of its other streams. */
const corner = { position: { x: 4, y: 4 } }

/** What the rain should show, worked out from the same sessions. */
const groupsOf = async (page: Page) => {
  await expect.poll(() => page.evaluate(() => window.operator.sessions.list().then((list) => list.length))).toBe(24)
  return toGroups(await page.evaluate(() => window.operator.sessions.list()), Date.now(), { windowHours: 24 })
}
/** Into Monitors at once, instead of after 6 seconds. */
const settle = async (page: Page) => {
  await expect(page.locator('[data-rain]')).toHaveAttribute('data-rain', 'settled')
  await page.keyboard.press('Escape')
  await landed(page)
}

test('every session has a button for each of its streams, which lead to their part of it', async ({ launch }) => {
  const { page } = await launch(demo)
  const groups = await groupsOf(page)
  await settle(page)
  const [busiest] = [...groups].sort((a, b) => b.streams.length - a.streams.length || Number(b.streams.some(({ kind }) => kind === 'files')) - Number(a.streams.some(({ kind }) => kind === 'files')))
  const buttons = rain(page).locator(`[data-key="${busiest.key}"]`)
  await expect(buttons).toHaveCount(busiest.streams.length)

  await rain(page).locator(`[data-key="${busiest.key}"][data-stream="files:files"]`).click()
  await expect(page.getByRole('complementary', { name: busiest.streams[0].label })).toBeVisible()
  await expect(page.locator('#session-files')).toBeFocused()
  await expect(page.locator('#session-files')).toBeInViewport()
})

test('the start-up is Downpour and then Monitors, once', async ({ launch }) => {
  const { page } = await launch(demo)
  await expect(layout(page)).toHaveAttribute('data-layout', 'downpour')
  await expect(rain(page).getByRole('button').first()).toBeAttached()
  await expect(layout(page)).toHaveAttribute('data-layout', 'monitors', { timeout: 9000 })
  await expect(layout(page)).toHaveAttribute('data-gliding', 'true')
  await landed(page)
  await goTo(page, 'SESSIONS')
  await goTo(page, 'RAIN')
  await expect(layout(page)).toHaveAttribute('data-layout', 'monitors')
  await page.reload()
  await expect(layout(page)).toHaveAttribute('data-layout', 'monitors')
})

test('choosing a layout ends the start-up, and is remembered', async ({ launch }) => {
  const first = await launch(demo)
  await first.page.getByRole('button', { name: 'DOWNPOUR' }).click()
  await goTo(first.page, 'SETTINGS')
  await goTo(first.page, 'RAIN')
  await expect(layout(first.page)).toHaveAttribute('data-layout', 'downpour')
  await expect.poll(() => first.page.evaluate(() => window.operator.settings.get())).toMatchObject({ rainLayout: 'downpour' })
})

test('pointing decodes a session and leaving lets it go', async ({ launch }) => {
  const { page } = await launch(demo)
  await groupsOf(page)
  await settle(page)
  const button = rain(page).getByRole('button').first()
  const name = (await button.getAttribute('aria-label'))!.split(',')[0]
  const { x, y } = (await button.boundingBox())!
  // In steps, because one jump doesn't count as a movement.
  await page.mouse.move(x + 6, y + 6, { steps: 3 })
  await expect(decoded(page)).toContainText(name)
  const link = (await decoded(page).getByRole('button', { name: 'Conversation' }).boundingBox())!
  await page.mouse.move(link.x + 6, link.y + 6)
  await expect(decoded(page)).toContainText(name)
  await page.mouse.move(20, 300, { steps: 3 })
  await expect(decoded(page)).toContainText('Each group is one session')
})

test('the keyboard reaches a subagent and opens it', async ({ launch }) => {
  const { page } = await launch(demo)
  const groups = await groupsOf(page)
  await settle(page)
  await expect(rain(page).locator('button[tabindex="0"]')).toHaveCount(1)
  await page.getByRole('button', { name: 'MONITORS' }).focus()
  await page.keyboard.press('Tab')
  const at = () => page.evaluate(() => ({ key: document.activeElement?.getAttribute('data-key'), stream: document.activeElement?.getAttribute('data-stream') }))
  const wanted = groups.find(({ streams, status }) => status === 'running' && streams.some(({ kind }) => kind === 'subagent'))!
  for (let i = 0; i < groups.length && (await at()).key !== wanted.key; i++) await page.keyboard.press('ArrowRight')
  await expect(decoded(page)).toContainText(wanted.streams[0].label)
  for (let i = 0; i < 8 && !(await at()).stream?.startsWith('subagent:'); i++) await page.keyboard.press('ArrowDown')
  const { stream } = await at()
  await page.keyboard.press('Enter')
  await expect(page.locator(`#session-subagent-${stream!.split(':')[1]}`)).toBeFocused()
})

test('a decoded session stays decoded while the window is resized', async ({ launch }) => {
  const launched = await launch(demo)
  const { page } = launched
  await groupsOf(page)
  await resize(launched, 1400)
  await settle(page)
  await rain(page).getByRole('button').first().focus()
  await page.keyboard.press('ArrowRight')
  const key = await page.evaluate(() => document.activeElement!.getAttribute('data-key'))
  for (const width of [480, 1400]) {
    await resize(launched, width)
    await expect(rain(page).locator(`[data-key="${key}"]`).first()).toBeFocused()
    await expect(rain(page).locator('[role="group"][data-picked="true"]')).toHaveCount(1)
    const places = await page.evaluate(() => {
      const stage = document.querySelector('[data-layout]')!.getBoundingClientRect()
      return [...document.querySelectorAll('[data-layout] [role="group"]')].map((group) => {
        const outer = group.getBoundingClientRect()
        return outer.left >= stage.left - 1 && outer.right <= stage.right + 1 && outer.bottom <= stage.bottom + 1
          && [...group.querySelectorAll('button')].every((button) => {
            const { left, right } = button.getBoundingClientRect()
            return left >= outer.left - 1 && right <= outer.right + 1
          })
      })
    })
    expect(places.length).toBeGreaterThan(0)
    expect(places.every(Boolean)).toBe(true)
  }
})

test('a first tap decodes and a second opens', async ({ launch }) => {
  const { page } = await launch(demo)
  await groupsOf(page)
  await settle(page)
  const tap = async () => {
    const box = (await rain(page).getByRole('group').first().boundingBox())!
    const session = await page.context().newCDPSession(page)
    const touchPoints = [{ x: box.x + 12, y: box.y + box.height - 40 }]
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints })
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  await tap()
  await expect(decoded(page).getByRole('button', { name: 'Conversation' })).toBeVisible()
  await tap()
  await expect(page.getByRole('heading', { name: 'SESSIONS' })).toBeVisible()
})

test('with less motion it opens in Monitors, still, and every stream still opens', async ({ launch }) => {
  const { page } = await launch(demo)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await groupsOf(page)
  await landed(page)
  const picture = () => page.locator('[data-layout] canvas').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())
  const before = await picture()
  await page.waitForTimeout(300)
  expect(await picture()).toBe(before)
  await rain(page).getByRole('button').first().click(corner)
  await expect(page.getByRole('heading', { name: 'SESSIONS' })).toBeVisible()
})

test('without sessions it says why', async ({ launch }) => {
  const { page } = await launch()
  await expect(page.getByRole('heading', { name: 'Listening for sessions' })).toBeVisible()
  await page.getByRole('button', { name: 'OPEN PLUGINS' }).click()
  await expect(page.getByRole('heading', { name: 'PLUGINS' })).toBeVisible()
})
