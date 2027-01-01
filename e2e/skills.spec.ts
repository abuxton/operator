import { appendFile, mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './app'

const demo = { env: { OPERATOR_DEMO: '1' } }
const places = (page: Page) => page.getByRole('navigation', { name: 'Places' })
const agent = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const goTo = (page: Page, label: string) => page.getByRole('navigation', { name: 'Screens' }).getByRole('button', { name: label, exact: true }).click()

async function open(page: Page) {
  await goTo(page, 'SKILLS')
  await expect(places(page)).toBeVisible({ timeout: 15_000 })
}
async function put(folder: string, body: string) {
  await mkdir(folder, { recursive: true })
  await writeFile(path.join(folder, 'SKILL.md'), `---\nname: ${path.basename(folder)}\ndescription: Does it.\n---\n${body}\n`)
}

test('shows skills by place and agent, and counts one that two agents share once', async ({ launch }, info) => {
  const dir = info.outputPath('files')
  const project = path.join(dir, 'shop')
  await put(path.join(dir, 'claude/skills/own'), 'Steps.')
  await put(path.join(project, '.claude/skills/shared'), '<script>document.title = "ran"</script>\n<img src=x onerror="document.title = \'ran\'">')
  await mkdir(path.join(project, '.git'))
  await writeFile(path.join(dir, 'skills.json'), '{}')
  const { app, page } = await launch({ env: { CLAUDE_CONFIG_DIR: path.join(dir, 'claude') } })
  await app.evaluate(({ dialog }, chosen) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [chosen] }) }, project)
  await open(page)
  await expect(agent(page, 'Claude').getByRole('button')).toHaveText([/^own/])
  await expect(agent(page, 'GitHub Copilot')).toContainText('None for every project.')
  await expect(agent(page, "Apple's model")).toContainText("Apple's model has no skills.")

  await places(page).getByRole('button', { name: 'ADD A FOLDER' }).click()
  const shop = places(page).getByRole('button', { name: /^shop/ })
  await expect(shop).toContainText('added by you')
  await expect(shop.getByLabel('1 skill')).toBeVisible()
  await shop.click()
  await expect(agent(page, 'Claude').getByRole('button')).toContainText('with G GitHub Copilot')
  await expect(agent(page, 'Claude')).toContainText('1 global skill also works here.')
  await expect(agent(page, 'GitHub Copilot').getByRole('button')).toContainText('with C Claude')
  await expect(page.getByText('2 skills · 2 to review')).toBeVisible()

  // What is in a skill is only ever text.
  await agent(page, 'Claude').getByRole('button').click()
  await expect(page.getByRole('list', { name: 'Source of SKILL.md' })).toContainText('<script>document.title = "ran"</script>')
  expect(await page.title()).not.toBe('ran')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'TAKE AWAY' }).click()
  await expect(shop).toHaveCount(0)
})

test('says which of two skills with one name an agent passes over', async ({ launch }, info) => {
  const project = path.join(info.outputPath('files'), 'shop')
  await put(path.join(project, '.github/skills/tidy'), 'One way.')
  await put(path.join(project, '.claude/skills/tidy'), 'Another way.')
  await mkdir(path.join(project, '.git'))
  const { app, page } = await launch()
  await app.evaluate(({ dialog }, chosen) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [chosen] }) }, project)
  await open(page)
  await places(page).getByRole('button', { name: 'ADD A FOLDER' }).click()
  await places(page).getByRole('button', { name: /^shop/ }).click()
  const passedOver = agent(page, 'GitHub Copilot').getByRole('button').filter({ hasText: 'NOT LOADED' })
  await expect(agent(page, 'GitHub Copilot').getByRole('button')).toHaveCount(2)
  await expect(passedOver).toHaveCount(1)
  await expect(agent(page, 'Claude').getByRole('button')).not.toContainText(/NOT LOADED|Copilot/)
  await passedOver.click()
  await expect(page.getByText('Copilot loads only the first skill of a name: .github/skills/tidy')).toBeVisible()
  await expect(page.getByRole('button', { name: 'MARK REVIEWED' })).toBeVisible()
})

test('a skill shows what is worth reading, and leads to its line', async ({ launch }) => {
  const { page } = await launch(demo)
  await open(page)
  const row = agent(page, 'Demo agent').getByRole('button', { name: /^chart-maker/ }).first()
  await row.click()
  await expect(page.getByRole('heading', { name: 'chart-maker' })).toBeFocused()
  const facts = page.locator('#skill-facts')
  for (const tag of ['RUNS ON LOAD', 'HOOK', 'TOOLS', 'SCRIPT', 'BINARY', 'HIDDEN', 'SAME NAME', 'ADDRESS']) await expect(facts.getByText(tag, { exact: true }).first(), tag).toBeVisible()
  await facts.getByRole('button', { name: /RUNS ON LOAD/ }).click()
  await expect(page.locator(':focus')).toHaveText('!`git diff HEAD`')
  await expect(page.locator(':focus')).toBeInViewport()
  await facts.getByRole('button', { name: /draw\.py/ }).click()
  await expect(page.getByRole('list', { name: 'Source of scripts/draw.py' })).toContainText('for line in sys.stdin:')
  await page.keyboard.press('Escape')
  await expect(row).toBeFocused()
})

test('a reviewed skill says so until it changes', async ({ launch }) => {
  const { app, page } = await launch(demo)
  await open(page)
  const row = agent(page, 'Demo agent').getByRole('button', { name: /^release-notes/ })
  await expect(row).toContainText('NOT REVIEWED')
  await row.click()
  await expect(page.getByText('Nothing flagged. Read it before you trust it.')).toBeVisible()
  await page.getByRole('button', { name: 'MARK REVIEWED' }).click()
  await expect(page.getByText('You reviewed it as it is now.')).toBeVisible()
  await page.getByRole('button', { name: 'BACK' }).click()
  await expect(row).not.toContainText('NOT REVIEWED')

  const userData = await app.evaluate(({ app: electron }) => electron.getPath('userData'))
  await appendFile(path.join(userData, 'plugin-data/demo/skills/own/release-notes/SKILL.md'), 'One more.\n')
  await goTo(page, 'TOKENS')
  await open(page)
  await expect(row).toContainText('CHANGED SINCE REVIEW')
  await page.getByRole('combobox', { name: 'Review' }).selectOption('changed')
  await expect(agent(page, 'Demo agent').getByRole('button')).toHaveCount(1)
})

test('a skill leads to the sessions that used it', async ({ launch }) => {
  const { page } = await launch(demo)
  await open(page)
  await agent(page, 'Demo agent').getByRole('button', { name: /^release-notes/ }).click()
  await page.getByRole('button', { name: 'USED IN 5 SESSIONS' }).click()
  await expect(page.getByRole('heading', { name: 'SESSIONS', exact: true })).toBeVisible()
  await expect(page.locator('[data-list] li')).toHaveCount(5)
  await page.getByRole('button', { name: /^USED THE SKILL release-notes/ }).click()
  await expect(page.locator('[data-list] li')).not.toHaveCount(5)
})

test('without any skills it says where it looked', async ({ launch }) => {
  const { page } = await launch()
  await open(page)
  await expect(page.getByRole('heading', { name: 'No skills yet' })).toBeVisible()
  await expect(page.getByText('~/.claude/skills', { exact: false }).first()).toBeVisible()
})
