import { chmod, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { createServer, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import type { Locator, Page } from '@playwright/test'
import { expect, test as base } from './app'
import { scan } from './scan'

base.skip(process.platform === 'win32', "Operator doesn't look for programs on Windows yet")

/** A list of skills like skills.sh, on this computer. `asked` has the whole address of every request. */
const test = base.extend<{ list: { url: string; asked: string[]; answer(how: (response: ServerResponse) => void): void } }>({
  // eslint-disable-next-line no-empty-pattern
  list: async ({}, use) => {
    const asked: string[] = []
    let how = (response: ServerResponse) => { response.end(JSON.stringify({ skills: FOUND })) }
    const server = createServer((request, response) => { asked.push(request.url!); how(response) })
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    await use({ url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/search`, asked, answer: (next) => { how = next } })
    server.closeAllConnections()
    await new Promise((done) => server.close(done))
  },
})

const skill = (source: string, name: string, installs: number) => ({ id: `${source}/${name}`, name, source, installs })
const FOUND = [
  skill('harbour/kit', 'beacon', 12_400), skill('tidewater/skills', 'sql-review', 1), skill('harbour/kit', '-rf', 5), skill('--global', 'cargo', 5),
  { ...skill('copperworks/skills', 'tags', 9), name: '<img src=x onerror=alert(1)>' },
]
const field = (page: Page) => page.getByRole('textbox', { name: 'Operator, I need…' })
const find = (page: Page) => page.getByRole('region', { name: 'Find new' })
const goToSkills = (page: Page) => page.getByRole('navigation', { name: 'Screens' }).getByRole('button', { name: 'SKILLS', exact: true }).click()

test('finds a skill, reviews its collection and installs it, with the keyboard alone', async ({ launch, list }, info) => {
  const at = (...parts: string[]) => path.join(info.outputPath('files'), ...parts)
  for (const name of ['anchor', 'beacon']) {
    await mkdir(at('kit/skills', name), { recursive: true })
    await writeFile(at('kit/skills', name, 'SKILL.md'), `---\nname: ${name}\ndescription: Does ${name}.\n---\nSteps.\n`)
  }
  await mkdir(at('shop/.git'), { recursive: true })
  await mkdir(at('bin'))
  await symlink(process.execPath, at('bin/node'))
  await writeFile(at('bin/npx'), `#!/bin/sh\nFAKE_NPX='${at('bin')}' exec '${process.execPath}' '${path.resolve('e2e/fake-npx/npx.mjs')}' "$@"\n`)
  await chmod(at('bin/npx'), 0o755)
  await writeFile(at('bin/kits.json'), JSON.stringify({ 'harbour/kit': at('kit') }))
  const { app, page } = await launch({ config: { npxPath: at('bin/npx') }, env: { OPERATOR_SKILLS_SEARCH_URL: list.url } })
  await app.evaluate(({ dialog }, chosen) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [chosen] }) }, at('shop'))
  await goToSkills(page)
  const press = async (name: string | RegExp, key = 'Enter') => {
    const button = page.getByRole('button', { name }).first()
    await button.focus()
    await page.keyboard.press(key)
  }
  await press('ADD A FOLDER')
  await press(/^shop/)
  await press('FIND A SKILL FOR THIS PROJECT')
  await expect(field(page)).toBeFocused()
  await page.keyboard.type('a skill to review a migration')
  await page.waitForTimeout(300)
  expect(list.asked).toEqual([])
  await page.keyboard.press('Enter')
  await expect(find(page).getByRole('status')).toHaveText('3 skills for “review a migration”')
  expect([...list.asked].sort()).toEqual(['/api/search?q=migration', '/api/search?q=migration&owner=review', '/api/search?q=review', '/api/search?q=review&owner=migration', '/api/search?q=review+a+migration'])
  await expect(page.getByText('Operator, I need…')).toBeVisible()
  await expect(field(page)).toHaveValue('a skill to review a migration')

  // What the tool could misread is left out, and markup is only text.
  const rows = find(page).getByRole('list', { name: 'Skills found' }).getByRole('listitem')
  await expect(rows).toHaveCount(3)
  // Where it goes, and another way to name one, are above the results.
  const top = async (locator: Locator) => (await locator.boundingBox())!.y
  expect(await top(page.getByText('What you choose goes in shop'))).toBeLessThan(await top(rows.nth(0)))
  expect(await top(page.getByRole('button', { name: 'NAME A REPOSITORY OR FOLDER' }))).toBeLessThan(await top(rows.nth(0)))
  // One that is named after a word comes first.
  await expect(rows.nth(0)).toContainText('1 install')
  await expect(rows.nth(1)).toContainText('12K installs')
  await expect(rows.nth(2)).toContainText('<img src=x onerror=alert(1)>')
  await expect(find(page).locator('img')).toHaveCount(0)
  await expect(rows.nth(1).getByRole('link', { name: 'GITHUB' })).toHaveAttribute('href', 'https://github.com/harbour/kit')

  await press(/^beacon/)
  await expect(page.getByRole('region', { name: 'Review' })).toContainText('Does beacon.', { timeout: 15_000 })
  await page.keyboard.press('Tab')
  await press('BACK')
  await expect(page.getByRole('button', { name: /^beacon/ })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', { name: 'Review' })).toContainText('Does beacon.', { timeout: 15_000 })
  const tick = page.getByRole('checkbox', { name: 'Choose beacon' })
  await tick.focus()
  await page.keyboard.press('Space')
  await press('Claude')
  await expect(page.getByRole('combobox', { name: 'In' }).locator('option:checked')).toHaveText('shop')
  await press(/^INSTALL 1 SKILL/)
  await page.getByRole('checkbox', { name: /read/i }).focus()
  await page.keyboard.press('Space')
  await press(/^INSTALL/)
  await expect(page.getByRole('heading', { name: 'What happened' })).toBeVisible()
  expect(await readFile(at('shop/.claude/skills/beacon/SKILL.md'), 'utf8')).toContain('Does beacon.')
  expect(list.asked).toHaveLength(5)

  // The list still has a skill that was taken out of its repository since.
  await rm(at('kit/skills/beacon'), { recursive: true })
  await page.getByRole('button', { name: 'BACK' }).click()
  await page.getByRole('button', { name: 'BACK' }).click()
  await find(page).getByRole('button', { name: /^beacon/ }).click()
  await expect(page.getByRole('region', { name: 'harbour/kit' }).getByText('“beacon” isn’t in this repository any more')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('list', { name: 'Skills in this collection' })).toContainText('anchor')
})

test('says what went wrong, and a repository can still be named', async ({ launch, list }) => {
  const { page } = await launch({ env: { OPERATOR_SKILLS_SEARCH_URL: list.url } })
  await goToSkills(page)
  const ask = async (words: string) => { await field(page).fill(words); await field(page).press('Enter') }
  await ask('a skill')
  await expect(find(page).getByRole('alert')).toHaveText('Say what it should do.')
  expect(list.asked).toEqual([])
  list.answer((response) => { response.end('{"skills":[]}') })
  await ask('to do lists')
  await expect(find(page).getByRole('status')).toHaveText('No skills for “to do lists”')
  for (const [how, words] of [
    [(response: ServerResponse) => { response.writeHead(429).end() }, 'too many questions'],
    [(response: ServerResponse) => { response.end('<html>') }, "an answer that Operator doesn't know"],
    [(response: ServerResponse) => { response.destroy() }, "couldn't be reached"],
  ] as const) {
    list.answer(how)
    await ask('charts')
    await expect(find(page).getByRole('alert')).toContainText(words)
  }
  await page.getByRole('button', { name: 'NAME A REPOSITORY OR FOLDER' }).click()
  await expect(page.getByRole('heading', { name: 'Install skills' })).toBeVisible()
})

test('finds the skill of someone by their name, and offers their repository when the list has none', async ({ launch, list }) => {
  const { page } = await launch({ env: { OPERATOR_SKILLS_SEARCH_URL: list.url } })
  await goToSkills(page)
  const ask = async (words: string) => { await field(page).fill(words); await field(page).press('Enter') }
  const open = find(page).getByRole('button', { name: /^OPEN / })
  await ask('harbour beacon skill')
  await expect(find(page).getByRole('listitem').first()).toContainText('harbour/kit')
  await expect(open).toHaveCount(0)
  await ask('Teach me lanternfish skills')
  await expect(find(page).getByRole('status')).toContainText('for “lanternfish skills”')
  await open.click()
  await expect(page.getByRole('heading', { name: 'Install skills' })).toBeVisible()
  await expect(page.getByText('lanternfish/skills').or(page.locator('input[value="lanternfish/skills"]')).first()).toBeVisible()
})

for (const calm of ['Reduce Motion', 'accessible mode']) {
  test(`nothing falls with ${calm}`, async ({ launch, list }) => {
    const waiting: ServerResponse[] = []
    const answer = () => { for (const response of waiting) response.end(JSON.stringify({ skills: FOUND })) }
    list.answer((response) => { waiting.push(response) })
    const { page } = await launch({ config: calm === 'accessible mode' ? { accessible: 'on' } : {}, env: { OPERATOR_SKILLS_SEARCH_URL: list.url } })
    if (calm === 'Reduce Motion') await page.emulateMedia({ reducedMotion: 'reduce' })
    await goToSkills(page)
    await field(page).fill('charts')
    await page.getByRole('button', { name: 'SEARCH', exact: true }).click()
    await expect(find(page).getByRole('status')).toHaveText('Searching for “charts”…')
    await expect(find(page).locator('canvas')).toHaveCount(0)
    // A second press doesn't ask again.
    await field(page).press('Enter')
    await expect.poll(() => list.asked.length).toBe(2)
    answer()
    await expect(find(page).getByRole('status')).toHaveText('3 skills for “charts”')
    expect(list.asked).toHaveLength(2)
    expect(await scan(page)).toEqual([])
  })
}

test('rain falls while it searches, and the results come out of it', async ({ launch, list }) => {
  const waiting: ServerResponse[] = []
  const answer = () => { for (const response of waiting) response.end(JSON.stringify({ skills: FOUND })) }
  list.answer((response) => { waiting.push(response) })
  const { page } = await launch({ env: { OPERATOR_SKILLS_SEARCH_URL: list.url } })
  await goToSkills(page)
  await field(page).fill('charts')
  await field(page).press('Enter')
  await expect(find(page).locator('canvas')).toBeVisible()
  await expect.poll(() => list.asked.length).toBe(2)
  answer()
  await expect(find(page).locator('canvas')).toHaveCount(0)
  await find(page).getByRole('button', { name: /^sql-review/ }).click({ trial: true })
})
