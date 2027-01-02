import type { ElectronApplication, Page } from '@playwright/test'
import { expect, test } from './app'

const demo = { env: { OPERATOR_DEMO: '1' } }
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })
const help = (page: Page) => page.getByRole('complementary', { name: /^HELP/ })

/** Chooses an item of the application's menu by its words, from the top menu down. */
const choose = (app: ElectronApplication, ...labels: string[]) => app.evaluate(({ Menu, BrowserWindow }, path) => {
  let items = Menu.getApplicationMenu()!.items
  for (const label of path.slice(0, -1)) items = items.find((item) => item.label === label)!.submenu!.items
  const item = items.find(({ label }) => label === path.at(-1))!
  item.click(undefined, BrowserWindow.getAllWindows()[0], undefined)
}, labels)
const ticked = (app: ElectronApplication) => app.evaluate(({ Menu }) =>
  Menu.getApplicationMenu()!.items.find(({ label }) => label === 'View')!.submenu!.items.filter(({ checked }) => checked).map(({ label }) => label))

test('the menus open the screens, the settings, the help and the rain', async ({ launch }) => {
  const { app, page } = await launch(demo)
  await expect.poll(() => ticked(app)).toEqual(['Rain'])
  await choose(app, 'View', 'Downpour')
  await expect.poll(() => ticked(app)).toEqual(['Rain', 'Downpour'])

  await choose(app, 'View', 'Monitors')
  await expect(page.locator('[data-layout]')).toHaveAttribute('data-layout', 'monitors')
  await expect.poll(() => ticked(app)).toEqual(['Rain', 'Monitors'])
  // Chosen again, it stays on.
  await choose(app, 'View', 'Monitors')
  expect(await ticked(app)).toEqual(['Rain', 'Monitors'])

  await choose(app, 'View', 'Tokens')
  await expect(heading(page, 'TOKENS')).toBeVisible()
  await expect.poll(() => ticked(app)).toEqual(['Tokens'])

  await choose(app, 'Operator', 'Settings For', 'Config file')
  await expect(page.locator('#config-file')).toBeFocused()

  await choose(app, 'Help', 'Keyboard Shortcuts')
  await expect(help(page).locator('#help-keys')).toBeFocused()
  await expect(help(page)).toContainText('SETTINGS')
  await choose(app, 'Help', 'What the Rain Means')
  await expect(heading(page, 'RAIN')).toBeAttached()
  await expect(help(page).locator('#marks')).toBeFocused()

  await choose(app, 'View', 'Refresh Sessions')
  await expect(page.locator('[data-rain="falling"]')).toBeAttached()
  await page.locator('[data-rain="settled"]').waitFor()
})

test('a menu ends the start-up, and waits for a question to be answered', async ({ launch }) => {
  const { app, page } = await launch({ ...demo, boot: true })
  await choose(app, 'View', 'Settings')
  await expect(heading(page, 'SETTINGS')).toBeVisible()
  await page.locator('#kept-numbers').getByRole('button', { name: 'CLEAR' }).click()
  await choose(app, 'View', 'Rain')
  await expect(page.locator('dialog:modal')).toBeVisible()
  await expect(heading(page, 'SETTINGS')).toBeVisible()
})

test('a closed window comes back with what the menu asked for', async ({ launch }) => {
  test.skip(process.platform !== 'darwin', 'Elsewhere, closing the window quits')
  const { app, page } = await launch(demo)
  await Promise.all([page.waitForEvent('close'), app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())])
  const [again] = await Promise.all([app.waitForEvent('window'), choose(app, 'View', 'Activity')])
  await expect(heading(again, 'ACTIVITY')).toBeVisible()
})

test('the menu can be used in the moment in which the window closes', async ({ launch }) => {
  const { app } = await launch(demo)
  const [again] = await Promise.all([app.waitForEvent('window'), app.evaluate(({ BrowserWindow, Menu }) => {
    const [window] = BrowserWindow.getAllWindows()
    const view = Menu.getApplicationMenu()!.items.find(({ label }) => label === 'View')!
    // Its page is gone by now, and the window itself goes next.
    window.webContents.once('destroyed', () => view.submenu!.items.find(({ label }) => label === 'Activity')!.click())
    window.close()
  })])
  await expect(heading(again, 'ACTIVITY')).toBeVisible()
})

test('the menu can be used when the window has only begun to close', async ({ launch }) => {
  const { app } = await launch(demo)
  const [again] = await Promise.all([app.waitForEvent('window'), app.evaluate(({ BrowserWindow, Menu }) => {
    const [window] = BrowserWindow.getAllWindows()
    const view = Menu.getApplicationMenu()!.items.find(({ label }) => label === 'View')!
    // Its page is still there, and would take the command with it.
    window.once('close', () => view.submenu!.items.find(({ label }) => label === 'Activity')!.click())
    // After the answer, which the closing could otherwise cut off.
    setImmediate(() => window.close())
  })])
  await expect(heading(again, 'ACTIVITY')).toBeVisible()
})

test('the icon in the menu bar is switched in Settings', async ({ launch }) => {
  test.skip(process.platform !== 'darwin', 'Only a Mac has it')
  const { app, page } = await launch(demo)
  await choose(app, 'Operator', 'Settings For', 'Menu bar')
  const names = page.getByLabel('Show session names in its menu')
  await names.check()
  await page.getByLabel('Show Operator in the menu bar').uncheck()
  await expect(names).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => window.operator.settings.get())).toMatchObject({ menuBarIcon: false, menuBarNames: true })
})
