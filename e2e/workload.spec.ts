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
/** Into Monitors, where a click opens a session. */
const settle = async (page: Page) => {
  await expect(page.locator('[data-rain]')).toHaveAttribute('data-rain', 'settled')
  // By keyboard, so that no mouse rests on the page.
  await page.keyboard.press('m')
  await landed(page)
}

test('every session has five streams, and a button for each part of it', async ({ launch }) => {
  const { page } = await launch(demo)
  const groups = await groupsOf(page)
  await settle(page)
  const [busiest] = [...groups].sort((a, b) => b.parts.length - a.parts.length)
  const buttons = rain(page).locator(`[data-key="${busiest.key}"]`)
  await expect(buttons).toHaveCount(5)

  await buttons.first().press('ArrowRight')
  await page.keyboard.press('ArrowLeft')
  await expect(decoded(page)).toContainText(busiest.streams[0].label)
  const parts = decoded(page).getByRole('button')
  await expect(parts).toHaveText(busiest.parts.map(({ label }) => label))
  await parts.getByText('Files', { exact: false }).click()
  await expect(page.getByRole('complementary', { name: busiest.streams[0].label })).toBeVisible()
  await expect(page.locator('#session-files')).toBeFocused()
  await expect(page.locator('#session-files')).toBeInViewport()
})

test('the rain falls on until a layout is chosen, which holds until the next launch', async ({ launch }) => {
  const { page } = await launch(demo)
  await expect(rain(page).getByRole('button').first()).toBeAttached()
  await page.waitForTimeout(7000)
  await expect(layout(page)).toHaveAttribute('data-layout', 'downpour')
  await settle(page)
  await goTo(page, 'SETTINGS')
  await goTo(page, 'RAIN')
  await expect(layout(page)).toHaveAttribute('data-layout', 'monitors')
  await page.reload()
  await expect(layout(page)).toHaveAttribute('data-layout', 'downpour')
})

test('it settles into Monitors by itself when that is the setting, but not while someone reads a session', async ({ launch }) => {
  const { page } = await launch(demo)
  await goTo(page, 'SETTINGS')
  await page.getByRole('button', { name: 'For a while' }).click()
  await expect(page.getByRole('button', { name: '6 seconds' })).toHaveAttribute('aria-pressed', 'true')
  await goTo(page, 'RAIN')
  await expect(page.locator('[data-rain]')).toHaveAttribute('data-rain', 'settled')
  const { x, y } = (await rain(page).getByRole('button').first().boundingBox())!
  await page.mouse.move(x + 6, y + 6, { steps: 3 })
  await page.waitForTimeout(6500)
  await expect(layout(page)).toHaveAttribute('data-layout', 'downpour')
  await page.mouse.move(20, 300, { steps: 3 })
  // Below 10 frames a second it takes longer: a frame never counts for more than 100 ms.
  await expect(layout(page)).toHaveAttribute('data-layout', 'monitors', { timeout: 30_000 })
})

test('REFRESH reads the sessions again and restarts the rain, in the same layout', async ({ launch }) => {
  const { app, page } = await launch(demo)
  await groupsOf(page)
  await settle(page)
  // Holds the answer back, to see that the rain waits for it.
  await app.evaluate(({ ipcMain }) => {
    const main = globalThis as unknown as { asked: number; answer(): void }
    main.asked = 0
    ipcMain.removeHandler('sessions.refresh')
    ipcMain.handle('sessions.refresh', () => new Promise<void>((resolve) => { main.asked++; main.answer = resolve }))
  })
  await page.keyboard.press('h')
  const refresh = page.getByRole('button', { name: 'REFRESH' })
  await refresh.press('Enter')
  await expect(page.locator('[data-rain]')).toHaveAttribute('data-rain', 'falling')
  await refresh.press('Enter')
  await page.waitForTimeout(2500)
  await expect(page.locator('[data-rain]')).toHaveAttribute('data-rain', 'falling')
  expect(await app.evaluate(() => (globalThis as unknown as { asked: number }).asked)).toBe(1)
  await app.evaluate(() => (globalThis as unknown as { answer(): void }).answer())
  await expect(page.locator('[data-rain]')).toHaveAttribute('data-rain', 'settled')
  await landed(page)
  await expect(refresh).toBeFocused()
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
  await expect(decoded(page)).toContainText('Point at a group')
})

test('a click in the rain opens the block layout, another opens the session, and Escape goes back', async ({ launch }) => {
  const { page } = await launch(demo)
  await groupsOf(page)
  await expect(page.locator('[data-rain]')).toHaveAttribute('data-rain', 'settled')
  await expect(layout(page)).toHaveAttribute('data-layout', 'downpour')
  const session = rain(page).getByRole('group').nth(3)
  const key = await session.getByRole('button').first().getAttribute('data-key')
  // The second click of a double click must not open whatever has moved under the pointer.
  await session.getByRole('button').first().dblclick(corner)
  await landed(page)
  await expect(rain(page).locator('[role="group"][data-picked="true"] [data-stream="main"]')).toHaveAttribute('data-key', key!)
  await page.keyboard.press('Escape')
  await expect(layout(page)).toHaveAttribute('data-layout', 'downpour')

  await settle(page)
  await rain(page).locator(`[data-key="${key}"][data-stream="main"]`).click(corner)
  await expect(page.getByRole('heading', { name: 'SESSIONS' })).toBeVisible()
})

test('the rain beside a session belongs to it', async ({ launch }) => {
  const launched = await launch(demo)
  const { page } = launched
  await groupsOf(page)
  await resize(launched, 1400)
  await settle(page)
  const session = rain(page).getByRole('group').first()
  const name = (await session.getAttribute('aria-label'))!
  const { x, y, width, height } = (await session.boundingBox())!
  await page.mouse.move(x + width - 12, y + height / 2, { steps: 3 })
  await expect(decoded(page)).toContainText(name)
  await page.mouse.click(x + width - 12, y + height / 2)
  await expect(page.getByRole('complementary', { name, exact: true })).toBeVisible()
})

test('the keyboard reaches a subagent and opens it', async ({ launch }) => {
  const { page } = await launch(demo)
  const groups = await groupsOf(page)
  await settle(page)
  await expect(rain(page).locator('button[tabindex="0"]')).toHaveCount(1)
  await page.getByRole('navigation').getByRole('button').last().focus()
  await page.keyboard.press('Tab')
  const at = () => page.evaluate(() => ({ key: document.activeElement?.getAttribute('data-key'), stream: document.activeElement?.getAttribute('data-stream') }))
  const wanted = groups.find(({ parts, status }) => status === 'running' && parts.some(({ id }) => id.startsWith('subagent:')))!
  for (let i = 0; i < groups.length && (await at()).key !== wanted.key; i++) await page.keyboard.press('ArrowRight')
  await expect(decoded(page)).toContainText(wanted.streams[0].label)
  const subagent = wanted.parts.find(({ id }) => id.startsWith('subagent:'))!
  const focused = decoded(page).getByRole('button', { name: subagent.label, exact: true })
  for (let i = 0; i < 12 && !(await focused.evaluate((button) => button === document.activeElement)); i++) await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(page.locator(`#session-subagent-${subagent.id.split(':')[1]}`)).toBeFocused()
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
    // The sessions take their new places a moment after the window has its new size.
    await expect.poll(() => page.evaluate(() => {
      const stage = document.querySelector('[data-layout]')!.getBoundingClientRect()
      const groups = [...document.querySelectorAll('[data-layout] [role="group"]')]
      return groups.length > 0 && groups.every((group) => {
        const outer = group.getBoundingClientRect()
        return outer.left >= stage.left - 1 && outer.right <= stage.right + 1 && outer.bottom <= stage.bottom + 1
          && [...group.querySelectorAll('button')].every((button) => {
            const { left, right } = button.getBoundingClientRect()
            return left >= outer.left - 1 && right <= outer.right + 1
          })
      })
    })).toBe(true)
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
  const { app, page } = await launch(demo)
  await resize({ app, page }, 900) // Before the first picture: macOS may shrink the window once it shows.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await groupsOf(page)
  await landed(page)
  const picture = () => page.locator('[data-layout] canvas').evaluateAll((all) => all.map((canvas) => (canvas as HTMLCanvasElement).toDataURL()))
  const before = await picture()
  // Drawing it again, as any change in the window does, gives the same picture.
  await page.evaluate(() => { window.dispatchEvent(new Event('resize')) })
  await page.waitForTimeout(300)
  expect(before).toHaveLength(2)
  expect(await picture()).toEqual(before)
  await rain(page).getByRole('button').first().click(corner)
  await expect(page.getByRole('heading', { name: 'SESSIONS' })).toBeVisible()
})

test('without sessions it says why', async ({ launch }) => {
  const { page } = await launch()
  await expect(page.getByRole('heading', { name: 'Listening for sessions' })).toBeVisible()
  await page.getByRole('button', { name: 'OPEN PLUGINS' }).click()
  await expect(page.getByRole('heading', { name: 'PLUGINS' })).toBeVisible()
})

test('the marks are explained, in letters or in icons', async ({ launch }) => {
  const { page } = await launch(demo)
  await groupsOf(page)
  const key = page.getByRole('region', { name: 'What the marks mean' })
  await page.keyboard.press('h')
  await expect(key).toContainText('Waiting for you')
  await expect(key.getByText('D', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(key).toBeHidden()

  await goTo(page, 'SETTINGS')
  await page.getByLabel('Icons instead of letters').check()
  await expect.poll(() => page.evaluate(() => window.operator.settings.get().then(({ agentIcons }) => agentIcons))).toBe(true)
  await goTo(page, 'RAIN')
  await page.keyboard.press('h')
  await expect(key).toContainText('Demo agent')
  await expect(key.getByText('D', { exact: true })).toHaveCount(0)
})

test('a session that waits for the person says so', async ({ launch }) => {
  const { page } = await launch(demo)
  const waiting = (await groupsOf(page)).filter((group) => group.waiting)
  expect(waiting).toHaveLength(1)
  await settle(page)
  await expect(rain(page).getByRole('button', { name: /waiting for you/ })).toHaveCount(1)
  await rain(page).locator(`[data-key="${waiting[0].key}"]`).first().focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowLeft')
  await expect(decoded(page)).toContainText('waiting for you')
})

test("a session's columns stand in an order of their own, or with the agent first", async ({ launch }) => {
  const { page } = await launch(demo)
  const keys = (await groupsOf(page)).map(({ key }) => key)
  /** Each session's streams from left to right. The agent's button covers the whole session, so the gap shows its place. */
  const orders = () => rain(page).evaluate((root, keys) => keys.map((key) => {
    const buttons = [...root.querySelectorAll<HTMLElement>(`[data-key="${key}"]`)]
    const columns = buttons.filter((button) => button.dataset.stream !== 'main').map((button) => ({ id: button.dataset.stream, at: button.offsetLeft, width: button.offsetWidth }))
    const main = buttons.find((button) => button.dataset.stream === 'main')
    // Just after coming back to the rain, the buttons aren't there yet.
    if (!main) return ''
    const middle = main.offsetWidth / 2
    const width = columns[0].width
    const slots = Array.from({ length: 5 }, (_, slot) => middle + (slot - 2.5) * width)
    return slots.map((at) => columns.find((column) => Math.abs(column.at - at) < width / 2)?.id ?? 'main').join(' ')
  }), keys)
  const fixed = 'main where state doing context'
  await expect.poll(orders).not.toContain('')
  const mixed = await orders()
  expect(new Set(mixed).size).toBeGreaterThan(keys.length / 2)
  expect(new Set(mixed.map((order) => order.split(' ')[0])).size).toBeGreaterThan(2)
  // Down goes one column to the right, wherever the agent's is.
  const order = mixed[0].split(' ')
  await rain(page).locator(`[data-key="${keys[0]}"][data-stream="main"]`).focus()
  await page.keyboard.press('ArrowDown')
  const next = order[(order.indexOf('main') + 1) % order.length]
  await expect(rain(page).locator(`[data-key="${keys[0]}"][data-stream="${next}"]`)).toBeFocused()
  await settle(page)
  expect(await orders()).toEqual(mixed)

  const random = page.getByText('an order of its own')
  await page.keyboard.press('h')
  await expect(random).toBeVisible()
  await page.keyboard.press('h')

  await goTo(page, 'SETTINGS')
  await page.getByRole('group', { name: "Order of a session's columns" }).getByRole('button', { name: 'AGENT FIRST' }).click()
  await goTo(page, 'RAIN')
  await landed(page)
  await expect.poll(async () => new Set(await orders())).toEqual(new Set([fixed]))
  await page.keyboard.press('h')
  await expect(page.getByRole('region', { name: 'What the marks mean' })).toBeVisible()
  await expect(random).toHaveCount(0)
})
