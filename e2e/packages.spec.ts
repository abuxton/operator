import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { ElectronApplication, Page } from '@playwright/test'
import { expect, test } from './app'
import { scan } from './scan'

test.skip(process.platform === 'win32', "Operator doesn't look for programs on Windows yet")

const agent = (page: Page) => page.getByRole('region', { name: 'Demo agent', exact: true })
const row = (page: Page) => agent(page).getByRole('button', { name: /^harbour-kit/ })

async function open(app: ElectronApplication, page: Page, project: string) {
  await mkdir(path.join(project, '.git'), { recursive: true })
  await app.evaluate(({ dialog }, chosen) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [chosen] }) }, project)
  await page.getByRole('navigation', { name: 'Screens' }).getByRole('button', { name: 'SKILLS', exact: true }).click()
  await page.getByRole('button', { name: 'ADD A FOLDER' }).click()
  await page.getByRole('navigation', { name: 'Places' }).getByRole('button', { name: /^shop/ }).click()
}
async function offers(page: Page) {
  await page.getByRole('button', { name: 'INSTALL A DEMO AGENT PLUGIN' }).click()
  await page.getByLabel('Where the plugins are').fill('demo/harbour')
  await page.getByRole('button', { name: 'OPEN', exact: true }).click()
  await expect(page.getByRole('list', { name: 'What demo/harbour has' })).toBeVisible({ timeout: 15_000 })
}

test('reads a plugin before it is installed in a project, updates it and removes it', async ({ launch }, info) => {
  test.setTimeout(90_000)
  const { app, page } = await launch({ env: { OPERATOR_DEMO: '1' } })
  const clean = async (where: string) => expect.soft(await scan(page), where).toEqual([])
  await open(app, page, info.outputPath('shop'))
  await offers(page)
  await clean('the offers')

  // One that would run a command to be installed only says so.
  await expect(page.getByText('./build-it.sh --here')).toBeVisible()
  await expect(page.getByRole('button', { name: /^made-here/ })).toHaveCount(0)
  // One that brings others can be read, and not installed.
  await page.getByRole('button', { name: /^fleet/ }).click()
  await expect(page.getByText('It brings others with it that you haven’t read: ship@harbour.')).toBeVisible()
  await expect(page.getByRole('button', { name: /^INSTALL/ })).toHaveCount(0)
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: /^harbour-kit/ }).click()
  await expect(page.getByRole('heading', { name: 'harbour-kit' })).toBeFocused()
  await expect(page.getByText('Nobody rated this.')).toBeVisible()
  const facts = page.locator('#skill-facts')
  for (const fact of [/HOOK.*tidy\.sh.*hooks\.json, line 2/, /SERVER.*node tides\.js/, /PROGRAM.*knot/, /RUNS ON LOAD.*git status.*anchor\/SKILL\.md/]) await expect(facts.getByRole('button', { name: fact })).toBeVisible()
  await expect(page.getByRole('list', { name: 'What it adds' }).getByRole('listitem')).toHaveText(['skill anchor', 'command cast-off', 'agent mate'])
  await clean('a plugin to read')
  await page.getByRole('button', { name: 'MARK REVIEWED' }).click()
  await expect(page.getByText('You reviewed this version.')).toBeVisible()

  await page.getByRole('button', { name: 'INSTALL…' }).click()
  await expect(page.getByLabel('Where it works')).toHaveValue(/.+/)
  await expect(page.locator('code', { hasText: /^node -e/ })).toBeVisible()
  await clean('before it is installed')
  const install = page.getByRole('button', { name: 'INSTALL IN shop' })
  await expect(install).toHaveAttribute('aria-disabled', 'true')
  await page.getByRole('checkbox', { name: /I’ve read what harbour-kit can do/ }).check()
  await install.click()
  await expect(page.getByRole('list', { name: 'Results' })).toHaveText('harbour-kit: installed.', { timeout: 15_000 })
  await page.getByRole('button', { name: 'SEE YOUR SKILLS' }).click()
  await expect(row(page)).toContainText('1.0.0')
  await expect(row(page)).toContainText('REVIEWED')
  // Its skill was read with it.
  const anchor = agent(page).getByRole('button', { name: /^anchor/ })
  await expect(anchor).toContainText('REVIEWED')
  await expect(anchor).not.toContainText('NOT REVIEWED')
  await anchor.click()
  await expect(page.getByText('You reviewed all of harbour-kit, which brought it.')).toBeVisible()
  await page.keyboard.press('Escape')

  await row(page).click()
  await clean('an installed plugin')
  await page.getByRole('button', { name: 'CHECK FOR UPDATES' }).click()
  await expect(page.getByText('No new version number.')).toBeVisible({ timeout: 15_000 })
  const shop = path.join(await app.evaluate(({ app }) => app.getPath('userData')), 'plugin-data/demo/shop/harbour-kit/plugin.json')
  await writeFile(shop, (await readFile(shop, 'utf8')).replace('1.0.0', '1.1.0'))
  await page.getByRole('button', { name: 'CHECK FOR UPDATES' }).click()
  await expect(page.getByText('There is a new version: 1.1.0.')).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: 'READ THE NEW VERSION' }).click()
  await expect(page.getByText('Version 1.0.0 is replaced by 1.1.0.')).toBeVisible({ timeout: 15_000 })
  await page.getByRole('checkbox', { name: /I’ve read/ }).check()
  await page.getByRole('button', { name: 'UPDATE', exact: true }).click()
  await expect(page.getByRole('list', { name: 'Results' })).toHaveText('harbour-kit: updated.', { timeout: 15_000 })
  await page.getByRole('button', { name: 'SEE YOUR SKILLS' }).click()

  await expect(page.getByRole('heading', { name: 'harbour-kit' })).toBeVisible()
  await expect(page.locator('article header').getByText('CHANGED SINCE REVIEW')).toBeVisible()
  await page.getByRole('button', { name: 'REMOVE', exact: true }).click()
  const ask = page.getByRole('dialog')
  await expect(ask.getByRole('checkbox', { name: /Also delete what the plugin saved/ })).not.toBeChecked()
  await expect(ask.locator('code')).toBeVisible()
  await expect(ask).toContainText('Its source stays in that project’s settings')
  await clean('the question before it is removed')
  await ask.getByRole('button', { name: 'REMOVE' }).click()
  await expect(row(page)).toHaveCount(0)
  await expect(agent(page)).toBeVisible()
})

test('says which program it needs when that is missing, and leads to where it is explained', async ({ launch }, info) => {
  const { app, page } = await launch({ env: { OPERATOR_DEMO: '1' }, config: { plugins: { settings: { 'claude/cli': { program: '/nowhere/claude' } } } } })
  await open(app, page, info.outputPath('shop'))
  await page.getByRole('button', { name: 'INSTALL A CLAUDE PLUGIN' }).click()
  await expect(page.getByText('Operator couldn’t find the program claude, 2.1.289 or later.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'CHECK AGAIN' })).toBeVisible()
  await page.getByRole('button', { name: 'OPEN THE PAGE OF CLAUDE' }).click()
  await expect(page.getByText(/Runs: claude, 2\.1\.289 or later\./)).toBeVisible()
  await expect(page.getByLabel('Claude Code program')).toHaveValue('/nowhere/claude')
})
