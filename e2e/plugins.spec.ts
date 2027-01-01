import type { Page } from '@playwright/test'
import { expect, test } from './app'

const demo = { env: { OPERATOR_DEMO: '1' } }
const sessions = (page: Page) => page.evaluate(() => window.operator.sessions.list())
const howMany = (page: Page) => () => sessions(page).then((list) => list.length)
const state = (page: Page, id: string) => () =>
  page.evaluate((wanted) => window.operator.plugins.list().then(({ plugins }) => plugins.find((plugin) => plugin.id === wanted)?.state), id)
const isAlive = (pid: number) => { try { process.kill(pid, 0); return true } catch { return false } }

test('shows the demo sessions, some from two platforms', async ({ launch }) => {
  const { page } = await launch(demo)
  await expect.poll(howMany(page)).toBe(24)
  await expect.poll(async () => (await sessions(page)).filter(({ platforms }) => platforms.length === 2).length).toBe(8)
  const [{ key }] = await sessions(page)
  expect(await page.evaluate((wanted) => window.operator.sessions.detail(wanted), key)).toHaveProperty('userMessages')
})

test('switching the demo agent off empties the list, and on fills it again, by keyboard', async ({ launch }) => {
  const { page } = await launch(demo)
  await expect.poll(howMany(page)).toBe(24)
  await page.getByRole('navigation').getByRole('button', { name: 'PLUGINS' }).click()
  const agent = page.getByRole('switch', { name: 'Demo agent' })
  await expect(page.getByRole('group', { name: 'Demo CLI' })).toContainText('READY')
  await agent.focus()
  await page.keyboard.press('Space')
  await expect(agent).toHaveAttribute('aria-checked', 'false')
  await expect.poll(howMany(page)).toBe(0)
  await page.keyboard.press('Space')
  await expect.poll(howMany(page)).toBe(24)
  await expect(page.getByRole('group', { name: 'Demo CLI' })).toContainText('24 sessions')
})

test('remembers a switch and a setting after a restart', async ({ launch }) => {
  const first = await launch(demo)
  await first.page.getByRole('navigation').getByRole('button', { name: 'PLUGINS' }).click()
  await first.page.getByRole('switch', { name: 'Demo desktop' }).click()
  await first.page.getByRole('button', { name: 'DETAILS: Demo agent' }).click()
  await first.page.getByLabel('Title prefix').fill('DEMO')
  await first.page.keyboard.press('Enter')
  const titled = (page: Page) => () => sessions(page).then((list) => list.filter(({ displayTitle }) => displayTitle.startsWith('DEMO ')).length)
  await expect.poll(titled(first.page)).toBe(22)
  await first.app.close()

  const { page } = await launch(demo)
  await expect.poll(titled(page)).toBe(22)
  expect(await state(page, 'demo/desktop')()).toBe('disabled')
})

test('a setting that changes while another value is being typed leaves the typing alone', async ({ launch }) => {
  const { page } = await launch(demo)
  await page.getByRole('navigation').getByRole('button', { name: 'PLUGINS' }).click()
  await page.getByRole('button', { name: 'DETAILS: Demo agent' }).click()
  const platform = page.getByRole('region', { name: 'SETTINGS' })
  const field = platform.getByLabel('Title prefix')
  const change = (titlePrefix: string) => page.evaluate((given) => window.operator.plugins.saveSettings('demo/cli', { titlePrefix: given }), titlePrefix)
  await change('FIRST')
  await expect(field).toHaveValue('FIRST')
  await field.fill('TYPED')
  await change('SECOND')
  await expect.poll(() => sessions(page).then((list) => list.some(({ displayTitle }) => displayTitle.startsWith('SECOND ')))).toBe(true)
  await expect(field).toHaveValue('TYPED')
  await platform.getByRole('button', { name: 'SAVE' }).click()
  await expect.poll(() => sessions(page).then((list) => list.some(({ displayTitle }) => displayTitle.startsWith('TYPED ')))).toBe(true)
})

test('a killed plugin keeps its sessions, and comes back at the first restart', async ({ launch }) => {
  const { app, page } = await launch(demo)
  await expect.poll(howMany(page)).toBe(24)
  const pid = await app.evaluate(({ app }) => app.getAppMetrics().find(({ name }) => name === 'Operator plugin: demo')!.pid)
  process.kill(pid, 'SIGKILL')
  await expect.poll(state(page, 'demo/cli'), { intervals: [20] }).toBe('stale')
  expect((await sessions(page)).every(({ stale }) => stale)).toBe(true)
  // The first restart is after 1 second and the next one 5 later. A busy Windows machine can need more than a second to start a process.
  await expect.poll(async () => (await sessions(page)).every(({ stale }) => !stale), { timeout: 5000, intervals: [50] }).toBe(true)
})

test('quitting leaves no plugin process behind', async ({ launch }) => {
  const { app, page } = await launch(demo)
  await expect.poll(howMany(page)).toBe(24)
  const pid = await app.evaluate(({ app }) => app.getAppMetrics().find(({ name }) => name === 'Operator plugin: demo')!.pid)
  await app.close()
  await expect.poll(() => isAlive(pid)).toBe(false)
})

test('refuses settings a plugin did not ask for, and folders not chosen in the folder window', async ({ launch }) => {
  const { page } = await launch(demo)
  const save = (values: Record<string, string>) => page.evaluate(
    (given) => window.operator.plugins.saveSettings('demo/cli', given).then(() => 'saved', (e: Error) => e.message), values)
  expect(await save({ nope: 'x' })).toContain('nope')
  expect(await save({ folder: '/etc' })).toContain('folder')
})

test('says what an agent that is not on this computer looked for', async ({ launch }) => {
  const { page } = await launch()
  await page.getByRole('navigation').getByRole('button', { name: 'PLUGINS' }).click()
  const platform = page.getByRole('group', { name: 'Claude Code' })
  await expect(platform).toContainText('NOT AVAILABLE')
  await expect(platform).toContainText('It looked in')
})
