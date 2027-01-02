import { chmod, mkdir, readFile, symlink, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import type { Page, TestInfo } from '@playwright/test'
import { expect, test } from './app'
import { scan } from './scan'

test.skip(process.platform === 'win32', "Operator doesn't look for programs on Windows yet")

const safe = { gen: 'Safe', socket: '0 alerts', snyk: 'Low Risk', flagged: false }
const agent = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const bar = (page: Page) => page.getByRole('group', { name: 'Install', exact: true })
const tick = (page: Page, name: string) => page.getByRole('checkbox', { name: `Choose ${name}` })
const row = (page: Page, name: string) => page.getByRole('list', { name: 'Skills in this collection' }).getByRole('button', { name: new RegExp(`^${name}`) })

/** A project, a collection called harbour/kit with four skills, and an npx that knows it. */
async function setUp(info: TestInfo) {
  const at = (...parts: string[]) => path.join(info.outputPath('files'), ...parts)
  const put = async (folder: string, body: string) => {
    await mkdir(folder, { recursive: true })
    await writeFile(path.join(folder, 'SKILL.md'), `---\nname: ${path.basename(folder)}\ndescription: Does ${path.basename(folder)}.\n---\n${body}\n`)
  }
  await mkdir(at('shop/.git'), { recursive: true })
  await put(at('kit/skills/anchor'), 'Steps.')
  await put(at('kit/skills/beacon'), 'First.\n\n!`git status`')
  await put(at('kit/skills/cargo'), 'Steps.')
  await put(at('kit/skills/dock'), 'Steps.')
  await writeFile(at('kit/ratings.json'), JSON.stringify({ anchor: safe, beacon: safe, cargo: { ...safe, snyk: 'High Risk', flagged: true }, dock: safe }))
  // The person's own skill, which has the name of one in the collection.
  await put(at('shop/.claude/skills/dock'), 'Mine.')
  await mkdir(at('bin'))
  await symlink(process.execPath, at('bin/node'))
  await writeFile(at('bin/npx'), `#!/bin/sh\nFAKE_NPX='${at('bin')}' exec '${process.execPath}' '${path.resolve('e2e/fake-npx/npx.mjs')}' "$@"\n`)
  await chmod(at('bin/npx'), 0o755)
  await writeFile(at('bin/kits.json'), JSON.stringify({ 'harbour/kit': at('kit') }))
  return { at, put, ran: () => readFile(at('bin/ran.txt'), 'utf8').then((text) => text.trim().split('\n'), () => []) }
}

async function open({ app, page }: { app: import('@playwright/test').ElectronApplication; page: Page }, project: string) {
  await app.evaluate(({ dialog }, chosen) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [chosen] }) }, project)
  await page.getByRole('navigation', { name: 'Screens' }).getByRole('button', { name: 'SKILLS', exact: true }).click()
  await page.getByRole('button', { name: 'ADD A FOLDER' }).click()
  await page.getByRole('navigation', { name: 'Places' }).getByRole('button', { name: /^shop/ }).click()
}
async function fetchKit(page: Page, source = 'harbour/kit') {
  await page.getByRole('button', { name: 'INSTALL SKILLS' }).click()
  await page.getByLabel('Where the skills are').fill(source)
  await page.getByRole('button', { name: 'FETCH' }).click()
  await expect(page.getByRole('list', { name: 'Skills in this collection' })).toBeVisible({ timeout: 15_000 })
}

test('reviews a collection, installs some of it in a project, updates one and removes it', async ({ launch }, info) => {
  const { at, put, ran } = await setUp(info)
  const launched = await launch({ config: { npxPath: at('bin/npx') } })
  const { page } = launched
  await open(launched, at('shop'))
  await fetchKit(page)
  await expect(page.getByText('4 skills, 0 reviewed.')).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'In' })).toHaveValue(/.+/)

  // Nothing is chosen for the person, and a name that is taken can't be.
  await expect(bar(page)).toContainText('0 chosen')
  await expect(row(page, 'dock')).toContainText('NAME TAKEN')
  await expect(tick(page, 'dock')).toHaveCount(0)
  await page.getByRole('button', { name: 'SELECT ALL' }).click()
  await expect(bar(page)).toContainText('3 chosen')
  await expect(bar(page)).toContainText('3 not reviewed')

  // The person's own skill is in the way in this project only.
  await page.getByRole('combobox', { name: 'In' }).selectOption({ label: 'EVERYWHERE' })
  await expect(tick(page, 'dock')).toBeVisible()
  await page.getByRole('combobox', { name: 'In' }).selectOption({ label: 'shop' })
  await expect(tick(page, 'dock')).toHaveCount(0)
  await tick(page, 'cargo').uncheck()

  await row(page, 'anchor').click()
  await expect(page.getByRole('region', { name: 'Review' })).toContainText('Low Risk')
  await expect(page.getByRole('list', { name: 'Source of SKILL.md' })).toContainText('Steps.')
  await page.getByRole('button', { name: 'MARK REVIEWED' }).click()
  await expect(page.getByText('You reviewed this version.')).toBeVisible()
  await page.getByRole('button', { name: 'NEXT NOT REVIEWED' }).click()
  await expect(page.getByRole('heading', { name: 'beacon' })).toBeFocused()
  await expect(page.getByRole('region', { name: 'Review' })).toContainText('RUNS ON LOAD')
  await expect(bar(page)).toContainText('1 not reviewed')

  const install = bar(page).getByRole('button', { name: /^INSTALL/ })
  await expect(install).toHaveAttribute('aria-disabled', 'true')
  await expect(bar(page)).toContainText('Choose who gets them.')
  await bar(page).getByRole('button', { name: 'Claude', exact: true }).click()
  await expect(install).toHaveText('INSTALL 2 SKILLS')
  await install.click()

  await expect(page.getByText(/^npx -y skills@\S+ add harbour\/kit --skill anchor --skill beacon -a claude-code -p /)).toBeVisible()
  await expect(page.getByText(at('shop/.claude/skills'), { exact: true })).toBeVisible()
  await expect(page.getByText('You haven’t marked beacon as reviewed.')).toBeVisible()
  const last = page.getByRole('button', { name: 'INSTALL 2 SKILLS' })
  await expect(last).toHaveAttribute('aria-disabled', 'true')
  expect(existsSync(at('shop/skills-lock.json'))).toBe(false)
  await page.getByRole('checkbox', { name: /^I’ve read what beacon can do/ }).check()
  await last.click()
  await expect(page.getByRole('list', { name: 'Results' }).getByRole('listitem')).toHaveText(['anchor: installed.', 'beacon: installed.'])
  await expect(page.getByText('Operator never commits anything.')).toBeVisible()
  expect(await readFile(at('shop/.claude/skills/dock/SKILL.md'), 'utf8')).toContain('Mine.')
  await page.getByRole('button', { name: 'SEE YOUR SKILLS' }).click()

  const installed = agent(page, 'Claude').getByRole('button', { name: /^anchor/ })
  await expect(installed).not.toContainText('NOT REVIEWED')
  await expect(agent(page, 'Claude').getByRole('button', { name: /^beacon/ })).toContainText('NOT REVIEWED')

  // Then its source moves on.
  await installed.click()
  const origin = page.locator('#skill-origin')
  await expect(origin).toContainText('harbour/kit')
  await origin.getByRole('button', { name: 'CHECK FOR UPDATES' }).click()
  await expect(origin.getByRole('status')).toHaveText('It is the newest version.')
  await put(at('kit/skills/anchor'), 'New steps.')
  await origin.getByRole('button', { name: 'CHECK FOR UPDATES' }).click()
  await origin.getByRole('button', { name: 'READ THE NEW VERSION' }).click()
  await expect(page.getByRole('list', { name: 'Source of SKILL.md' })).toContainText('New steps.')
  await page.getByRole('button', { name: 'UPDATE', exact: true }).click()
  await expect(page.getByRole('list', { name: 'Results' })).toHaveText('anchor: updated.')
  expect(await readFile(at('shop/.claude/skills/anchor/SKILL.md'), 'utf8')).toContain('New steps.')
  await page.getByRole('button', { name: 'SEE YOUR SKILLS' }).click()

  await origin.getByRole('button', { name: 'REMOVE' }).click()
  await expect(page.getByRole('dialog')).toContainText(at('shop/.claude/skills/anchor'))
  await page.getByRole('dialog').getByRole('button', { name: 'REMOVE' }).click()
  await expect(agent(page, 'Claude').getByRole('button', { name: /^beacon/ })).toBeVisible()
  await expect(installed).toHaveCount(0)
  expect(existsSync(at('shop/.claude/skills/anchor'))).toBe(false)
  for (const line of await ran()) expect(line).toMatch(/^--prefix /)
})

test('a flagged skill needs the tick, and a skill two agents share goes in one folder', async ({ launch }, info) => {
  const { at } = await setUp(info)
  const launched = await launch({ config: { npxPath: at('bin/npx') } })
  const { page } = launched
  await open(launched, at('shop'))
  await fetchKit(page)
  await expect(row(page, 'cargo')).toContainText('flagged')
  await tick(page, 'cargo').check()
  for (const name of ['Claude', 'GitHub Copilot']) await bar(page).getByRole('button', { name, exact: true }).click()
  await bar(page).getByRole('button', { name: /^INSTALL/ }).click()
  const last = page.getByRole('button', { name: 'INSTALL FOR CLAUDE AND GITHUB COPILOT IN shop' })
  await expect(last).toHaveAttribute('aria-disabled', 'true')
  await page.getByRole('checkbox').check()
  await last.click()
  await page.getByRole('button', { name: 'SEE YOUR SKILLS' }).click()
  await expect(agent(page, 'GitHub Copilot').getByRole('button', { name: /^cargo/ })).toContainText('with C Claude')
})

test('without Node it says what to do, and goes on once it is there', async ({ launch }, info) => {
  const { at } = await setUp(info)
  const launched = await launch({ config: { npxPath: at('later/npx') } })
  const { page } = launched
  await open(launched, at('shop'))
  await page.getByRole('button', { name: 'INSTALL SKILLS' }).click()
  await expect(page.getByText('brew install node', { exact: true })).toBeVisible()
  await symlink(at('bin'), at('later'))
  await page.getByRole('button', { name: 'CHECK AGAIN' }).click()
  await expect(page.getByLabel('Where the skills are')).toBeVisible()
  await page.getByLabel('Where the skills are').fill('git@example.com:a/b')
  await page.getByRole('button', { name: 'FETCH' }).click()
  await expect(page.getByRole('alert')).toHaveText('ERROR: Use the address that starts with https://.')
})

for (const config of [{}, { accessible: 'on' }]) {
  test(`each step works with the keyboard, and a scan finds nothing wrong, ${config.accessible ? 'in accessible mode' : 'as usual'}`, async ({ launch }, info) => {
    const { at } = await setUp(info)
    const launched = await launch({ config: { npxPath: at('bin/npx'), ...config } })
    const { page } = launched
    const check = async (where: string) => expect.soft(await scan(page), where).toEqual([])
    const press = async (locator: ReturnType<Page['locator']>, key = 'Enter') => { await locator.focus(); await page.keyboard.press(key) }
    await open(launched, at('shop'))
    await press(page.getByRole('button', { name: 'INSTALL SKILLS' }))
    await expect(page.getByRole('heading', { name: 'Install skills' })).toBeFocused()
    await expect(page.getByLabel('Where the skills are')).toBeVisible()
    await check('source')
    await page.getByLabel('Where the skills are').focus()
    await page.keyboard.type('harbour/kit')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: 'harbour/kit' })).toBeFocused({ timeout: 15_000 })
    await press(row(page, 'beacon'))
    await expect(page.getByText('runs as soon as the skill loads')).toBeVisible()
    await press(tick(page, 'beacon'), 'Space')
    await press(bar(page).getByRole('button', { name: 'Claude', exact: true }))
    await check('collection')
    await press(bar(page).getByRole('button', { name: /^INSTALL/ }))
    await expect(page.getByRole('heading', { name: 'Before you install' })).toBeFocused()
    await press(page.getByRole('checkbox'), 'Space')
    await check('confirm')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('heading', { name: 'harbour/kit' })).toBeFocused()
    await press(bar(page).getByRole('button', { name: /^INSTALL/ }))
    await press(page.getByRole('checkbox'), 'Space')
    await press(page.getByRole('button', { name: /^INSTALL FOR CLAUDE/ }))
    await expect(page.getByRole('heading', { name: 'What happened' })).toBeFocused()
    await check('result')
  })
}

test('a collection that does not come can be tried again, and one that is slow says what it may wait for', async ({ launch }, info) => {
  const { at } = await setUp(info)
  await writeFile(at('bin/once.json'), JSON.stringify({ 'harbour/kit': 'fail', [at('kit')]: 'hang' }))
  const launched = await launch({ config: { npxPath: at('bin/npx') } })
  const { page } = launched
  await open(launched, at('shop'))
  await page.getByRole('button', { name: 'INSTALL SKILLS' }).click()
  await page.getByLabel('Where the skills are').fill('harbour/kit')
  await page.getByRole('button', { name: 'FETCH' }).click()
  await expect(page.getByRole('alert')).toContainText('The connection was lost')
  await page.getByRole('button', { name: 'TRY AGAIN' }).click()
  await expect(page.getByRole('list', { name: 'Skills in this collection' })).toBeVisible({ timeout: 15_000 })

  await page.getByRole('button', { name: 'BACK' }).click()
  await page.getByLabel('Where the skills are').fill(at('kit'))
  await page.getByRole('button', { name: 'FETCH' }).click()
  await expect(page.getByText('This takes longer than usual.')).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: 'CANCEL' }).click()
  await expect(page.getByRole('button', { name: 'FETCH' })).toBeVisible()
})

test('what is there already can be asked again, and it says so while it is not known', async ({ launch }, info) => {
  const { at } = await setUp(info)
  await writeFile(at('bin/once.json'), JSON.stringify({ agents: 'fail' }))
  const launched = await launch({ config: { npxPath: at('bin/npx') } })
  const { page } = launched
  await open(launched, at('shop'))
  await fetchKit(page)
  await expect(page.getByRole('alert')).toContainText('The connection was lost')
  await writeFile(at('bin/once.json'), JSON.stringify({ agents: 'slow' }))
  await page.getByRole('button', { name: 'TRY AGAIN' }).click()
  await expect(page.getByText('Checking what is installed already…')).toBeVisible()
  await expect(row(page, 'dock')).toContainText('NAME TAKEN', { timeout: 15_000 })
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByText('Checking what is installed already…')).toHaveCount(0)
})
