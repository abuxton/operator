import type { Page } from '@playwright/test'
import { expect, intoDownpour, resize, test } from './app'

const demo = { env: { OPERATOR_DEMO: '1' } }
const rain = (page: Page) => page.getByRole('toolbar', { name: 'Sessions', exact: true })
const help = (page: Page) => page.getByRole('complementary', { name: /^HELP/ })
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })
const focused = (page: Page) => page.evaluate(() => ({
  key: document.activeElement?.getAttribute('data-key') ?? null, stream: document.activeElement?.getAttribute('data-stream') ?? null,
}))
const sessions = (page: Page) => rain(page).locator('button[data-stream="main"]').evaluateAll((all) => all.map((button) => button.getAttribute('data-key')))
async function raining(page: Page) {
  await page.locator('[data-rain="settled"]').waitFor()
  await intoDownpour(page)
  await expect.poll(() => sessions(page).then(({ length }) => length)).toBeGreaterThan(5)
}

test('? and h open the help on every screen, and the same key or Escape closes it', async ({ launch }) => {
  const { page } = await launch(demo)
  for (const [index, name] of ['RAIN', 'SESSIONS', 'TOKENS', 'ACTIVITY', 'SKILLS', 'PLUGINS', 'SETTINGS'].entries()) {
    await page.keyboard.press(String(index + 1))
    await expect(heading(page, name)).toBeVisible()
    await page.keyboard.press('?')
    await expect(help(page)).toBeFocused()
    await expect(help(page)).toContainText(name)
    await page.keyboard.press(index % 2 ? 'Escape' : 'h')
    await expect(help(page)).toHaveCount(0)
  }
})

test('Escape closes only the help, and the focus goes back', async ({ launch }) => {
  const { page } = await launch(demo)
  await raining(page)
  await page.keyboard.press('m')
  await expect(page.locator('[data-layout]')).toHaveAttribute('data-layout', 'monitors')
  await page.keyboard.press('ArrowRight')
  const at = await focused(page)
  await page.keyboard.press('h')
  await page.keyboard.press('Escape')
  await expect(help(page)).toHaveCount(0)
  await expect(page.locator('[data-layout]')).toHaveAttribute('data-layout', 'monitors')
  expect(await focused(page)).toEqual(at)
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-layout]')).toHaveAttribute('data-layout', 'downpour')
})

test('a slider beside the rain keeps its arrow keys', async ({ launch }) => {
  const { page } = await launch(demo)
  await raining(page)
  // As on the rain test page, which the built app doesn't have.
  await page.evaluate(() => {
    const slider = Object.assign(document.createElement('input'), { type: 'range', value: '50' })
    slider.setAttribute('aria-label', 'Test slider')
    document.body.append(slider)
  })
  const slider = page.getByLabel('Test slider')
  await slider.focus()
  await page.keyboard.press('ArrowRight')
  await expect(slider).toHaveValue('51')
  await page.keyboard.press('ArrowDown')
  await expect(slider).toHaveValue('50')
  await expect(slider).toBeFocused()
})

test('single keys do nothing while typing, with a modifier, or when switched off', async ({ launch }) => {
  const { page } = await launch(demo)
  await raining(page)
  for (const held of ['Meta', 'Control', 'Alt']) await page.keyboard.press(`${held}+h`)
  await expect(help(page)).toHaveCount(0)

  await page.keyboard.press('2')
  const search = page.getByRole('searchbox').or(page.getByRole('textbox')).first()
  await search.fill('')
  await search.pressSequentially('h1?m')
  await expect(search).toHaveValue('h1?m')
  await expect(help(page)).toHaveCount(0)
  await expect(heading(page, 'SESSIONS')).toBeVisible()
  await search.press('Escape')

  await page.getByRole('navigation').getByRole('button', { name: 'SETTINGS' }).click()
  await page.getByLabel('Single keys').uncheck()
  await expect.poll(() => page.evaluate(() => window.operator.settings.get().then(({ singleKeys }) => singleKeys))).toBe(false)
  await page.keyboard.press('1')
  await page.keyboard.press('h')
  await expect(help(page)).toHaveCount(0)
  await expect(heading(page, 'SETTINGS')).toBeVisible()
  await page.getByRole('navigation').getByRole('button', { name: 'HELP', exact: true }).click()
  await expect(help(page)).toContainText('Single keys are off')
  await page.keyboard.press(`${process.platform === 'darwin' ? 'Meta' : 'Control'}+Digit1`)
  await expect(heading(page, 'RAIN')).toBeVisible()
})

test('the arrows steer the rain without a Tab first, also beside the help', async ({ launch }) => {
  const launched = await launch(demo)
  const { page } = launched
  await resize(launched, 1400)
  await raining(page)
  const order = await sessions(page)
  await page.keyboard.press('ArrowRight')
  expect(await focused(page)).toEqual({ key: order[0], stream: 'main' })
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowDown')
  const along = await focused(page)
  expect(along.key).toBe(order[1])
  expect(along.stream).not.toBe('main')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  expect((await focused(page)).key).toBe(order.at(-1))

  await page.keyboard.press('?')
  await expect(help(page)).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(help(page)).toBeVisible()
  const { key } = await focused(page)
  expect(key).not.toBeNull()
  // The rain made room, so nothing is under the help.
  const edge = (await help(page).boundingBox())!.x
  await expect.poll(async () => {
    const box = (await rain(page).boundingBox())!
    return box.x + box.width
  }).toBeLessThanOrEqual(edge + 1)

  await page.keyboard.press('Enter')
  await expect(page.locator('[data-layout]')).toHaveAttribute('data-layout', 'monitors')
  await page.keyboard.press('Enter')
  await expect(heading(page, 'SESSIONS')).toBeVisible()
})

test('the arrows go on from the session under the pointer', async ({ launch }) => {
  const launched = await launch(demo)
  const { page } = launched
  await resize(launched, 1400)
  await raining(page)
  const order = await sessions(page)
  const box = (await rain(page).getByRole('group').nth(3).boundingBox())!
  await page.mouse.move(box.x + 12, box.y + 60, { steps: 3 })
  await expect(rain(page).locator('[role="group"][data-picked="true"]')).toHaveCount(1)
  await page.keyboard.press('ArrowRight')
  expect((await focused(page)).key).toBe(order[4])
})

test('r goes to the session that waits', async ({ launch }) => {
  const { page } = await launch(demo)
  await raining(page)
  await page.keyboard.press('r')
  await expect(page.locator(':focus')).toHaveAttribute('aria-label', /waiting for you/)
  const before = await focused(page)
  await page.keyboard.press('r')
  expect(await focused(page)).toEqual(before)
})

test('in a narrow window the help makes way for what gets the focus', async ({ launch }) => {
  const launched = await launch(demo)
  const { page } = launched
  await resize(launched, 700)
  await raining(page)
  await page.keyboard.press('h')
  await expect(help(page)).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(help(page)).toHaveCount(0)
  expect((await focused(page)).key).not.toBeNull()
})

test('a wall has the help and the steering, but no other screens', async ({ launch }) => {
  const { app, page } = await launch({ env: { ...demo.env, OPERATOR_EXTRA_SCREEN: '1' } })
  await raining(page)
  await page.keyboard.press('h')
  const [wall] = await Promise.all([app.waitForEvent('window'), page.getByRole('button', { name: 'ALL SCREENS' }).click()])
  await intoDownpour(wall)
  await expect.poll(() => sessions(wall).then(({ length }) => length)).toBeGreaterThan(2)
  await wall.keyboard.press('ArrowRight')
  expect((await focused(wall)).key).not.toBeNull()
  await wall.keyboard.press('h')
  await expect(help(wall)).toBeVisible()
  await expect(help(wall)).not.toContainText('Open a screen')
  // Closes the help and not the wall.
  await wall.keyboard.press('Escape')
  await expect(help(wall)).toHaveCount(0)
  await wall.keyboard.press('m')
  await expect(wall.locator('[data-layout]')).toHaveAttribute('data-layout', 'monitors')

  // One session waits, so it is on one of the two screens, and the other says that it has none.
  for (const each of [page, wall]) await each.keyboard.press('r')
  const answers = await Promise.all([page, wall].map(async (each) => ({
    found: /waiting for you/.test(await each.locator(':focus').first().getAttribute('aria-label').catch(() => null) ?? ''),
    said: await each.getByText('No session here is waiting for you.').count() === 1,
  })))
  expect(answers.filter(({ found }) => found)).toHaveLength(1)
  expect(answers.filter(({ said }) => said)).toHaveLength(1)
})

test('the help leads to the page of an agent, and explains the marks of every column', async ({ launch }) => {
  const { page } = await launch(demo)
  await raining(page)
  await page.keyboard.press('h')
  const marks = page.getByRole('region', { name: 'What the marks mean' })
  for (const column of ['Agent', 'Where it runs', 'State', 'What it’s doing', 'Context']) await expect(marks.getByRole('heading', { name: column })).toBeVisible()
  await marks.getByRole('button', { name: 'Demo agent' }).click()
  await expect(heading(page, 'Demo agent')).toBeFocused()
  await expect(help(page)).toHaveCount(0)
  // Escape takes the help first and then the page.
  await page.keyboard.press('h')
  await page.keyboard.press('Escape')
  await expect(heading(page, 'Demo agent')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(heading(page, 'PLUGINS')).toBeVisible()
})

test('the controls of the rain are in the help, and have arrow keys of their own', async ({ launch }) => {
  const { page } = await launch({ env: { ...demo.env, OPERATOR_EXTRA_SCREEN: '1' } })
  await raining(page)
  const controls = page.getByRole('toolbar', { name: 'Controls of the rain' })
  await expect(controls).toHaveCount(0)
  await expect(page.getByText('RUNNING')).toBeVisible()
  await page.keyboard.press('?')
  await expect(help(page)).toBeFocused()

  await page.keyboard.press('ArrowDown')
  const at = (name: string) => controls.getByRole('button', { name })
  await expect(at('FULL RAIN')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(at('DOWNPOUR')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(at('MONITORS')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-layout]')).toHaveAttribute('data-layout', 'monitors')
  await expect(at('MONITORS')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('ArrowRight')
  await expect(at('ALL SCREENS')).toBeFocused()
  await expect(at('ALL SCREENS')).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Space')
  await expect(at('ALL SCREENS')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Space')
  await expect(at('ALL SCREENS')).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(at('DOWNPOUR')).toBeFocused()

  // On into the help, and from there left and right steer the rain as before.
  await page.keyboard.press('ArrowDown')
  await expect(help(page)).toBeFocused()
  await page.keyboard.press('ArrowRight')
  expect((await focused(page)).key).not.toBeNull()
  await page.keyboard.press('h')
  await expect(controls).toHaveCount(0)
})
