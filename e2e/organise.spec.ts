import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { appendFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { ElectronApplication, Page, TestInfo } from '@playwright/test'
import { expect, resize, test } from './app'

const ID = '00000000-0000-4000-8000-000000000001'
const rows = (page: Page) => page.getByRole('list', { name: 'Sessions' }).getByRole('listitem')
const detail = (page: Page) => page.getByRole('complementary')
const userData = (app: ElectronApplication) => app.evaluate(({ app }) => app.getPath('userData'))

async function open({ page }: { page: Page }) {
  await page.getByRole('navigation').getByRole('button', { name: 'SESSIONS' }).click()
  await expect(page.locator('[data-rain]')).toHaveAttribute('data-rain', 'settled')
}
async function openSession(page: Page, title: string) {
  await rows(page).filter({ hasText: title }).first().getByRole('button').click()
  await expect(detail(page)).toBeVisible()
}

/** A Claude Code session that ran in a folder of this test's own. */
function claudeIn(testInfo: TestInfo) {
  const dir = testInfo.outputPath('claude')
  const cwd = testInfo.outputPath('work')
  const project = path.join(dir, 'projects', '-work')
  mkdirSync(path.join(cwd, 'src'), { recursive: true })
  mkdirSync(project, { recursive: true })
  writeFileSync(path.join(cwd, 'src', 'kept.ts'), '')
  const edit = (file: string) => ({ type: 'tool_use', id: file, name: 'Edit', input: { file_path: path.join(cwd, 'src', file) } })
  writeFileSync(path.join(project, `${ID}.jsonl`), [
    { type: 'user', cwd, timestamp: '2026-01-01T00:00:01.000Z', message: { content: 'Tidy the shelves' } },
    { type: 'assistant', cwd, timestamp: '2026-01-01T00:00:02.000Z', message: { id: 'm1', model: 'claude-sample', content: [edit('kept.ts'), edit('deleted.ts')], usage: { input_tokens: 10, output_tokens: 5 } } },
  ].map((line) => JSON.stringify(line)).join('\n'))
  return { cwd, env: { CLAUDE_CONFIG_DIR: dir } }
}

test('tags, notes, pins and names work for every agent and survive a restart', async ({ launch }, testInfo) => {
  const copilot = testInfo.outputPath('copilot')
  cpSync('plugins/copilot/__fixtures__', copilot, { recursive: true })
  const env = { ...claudeIn(testInfo).env, COPILOT_HOME: copilot, OPERATOR_DEMO: '1' }
  const first = await launch({ env })
  await resize(first, 1300)
  await open(first)
  const names: [string, string][] = [['Tidy the shelves', 'claude one'], ['Box: a start', 'copilot one'], ['Fix login redirect', 'demo one']]
  for (const [title, name] of names) {
    await first.page.getByRole('searchbox').fill(title)
    await openSession(first.page, title)
    const panel = detail(first.page)
    await panel.getByLabel('Add a tag').fill('Shared, shared')
    await panel.getByLabel('Add a tag').press('Enter')
    await panel.getByLabel('Add a tag').fill(name.split(' ')[0])
    await panel.getByLabel('Add a tag').press('Enter')
    await panel.getByRole('button', { name: 'PIN', exact: true }).click()
    await panel.getByRole('button', { name: 'RENAME' }).click()
    await panel.getByLabel('Name', { exact: true }).fill(name)
    await panel.getByLabel('Name', { exact: true }).press('Enter')
    await expect(panel.getByRole('button', { name: 'RENAME' })).toBeFocused()
    await panel.getByLabel('Your notes').fill(`note for ${name}`)
    await first.page.getByRole('searchbox').fill(name)
    await expect(rows(first.page)).toHaveCount(1)
  }
  // The last note was typed just now. Quitting must not lose it.
  await detail(first.page).getByLabel('Your notes').fill('the last words')
  await first.app.close()

  const { app, page } = await launch({ env })
  await resize({ app, page }, 1300)
  await open({ page })
  for (const at of [0, 1, 2]) await expect(rows(page).nth(at)).toContainText('PINNED')
  await page.getByRole('group', { name: 'Your tags' }).getByRole('button', { name: '#Shared' }).click()
  await expect(rows(page)).toHaveCount(3)
  for (const [, name] of names) {
    await openSession(page, name)
    await expect(detail(page).getByRole('list', { name: 'Your tags' })).toContainText(`#${name.split(' ')[0]}`)
    await expect(detail(page).getByLabel('Your notes')).toHaveValue(name === 'demo one' ? 'the last words' : `note for ${name}`)
  }

  await page.getByRole('group', { name: 'Your tags' }).getByRole('button', { name: '#Shared' }).click()
  await page.getByRole('group', { name: 'Your tags' }).getByRole('button', { name: '#claude' }).click()
  await page.getByRole('group', { name: 'Your tags' }).getByRole('button', { name: '#copilot' }).click()
  await expect(rows(page)).toHaveCount(2)
  // An empty name brings the original back.
  await openSession(page, 'claude one')
  await detail(page).getByRole('button', { name: 'RENAME' }).click()
  await detail(page).getByLabel('Name', { exact: true }).fill('')
  await detail(page).getByRole('button', { name: 'SAVE' }).click()
  await expect(detail(page).getByRole('heading', { name: 'Tidy the shelves' })).toBeVisible()
  await expect(rows(page).filter({ hasText: 'Tidy the shelves' })).toHaveCount(1)
})

test('a note goes to the session it was typed in, even when another is opened at once', async ({ launch }) => {
  const launched = await launch({ env: { OPERATOR_DEMO: '1' } })
  const { page } = launched
  await resize(launched, 1300)
  await open(launched)
  const notes = detail(page).getByLabel('Your notes')
  await rows(page).nth(0).getByRole('button').click()
  await notes.fill('for the first')
  await rows(page).nth(1).getByRole('button').click()
  await expect(notes).toHaveValue('')
  await rows(page).nth(0).getByRole('button').click()
  await expect(notes).toHaveValue('for the first')
  // Escape cancels a new name without closing the session.
  await detail(page).getByRole('button', { name: 'RENAME' }).click()
  await page.keyboard.press('Escape')
  await expect(detail(page).getByRole('button', { name: 'RENAME' })).toBeFocused()
})

test('archives a session in Operator only, and brings it back when asked or when it is used again', async ({ launch }, testInfo) => {
  const { cwd, env } = claudeIn(testInfo)
  const folder = env.CLAUDE_CONFIG_DIR
  const transcript = path.join(folder, 'projects', '-work', `${ID}.jsonl`)
  const files = () => readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name)).map((file) => [file, readFileSync(file, 'utf8'), statSync(file).mtimeMs])
  const before = files()
  const first = await launch({ env })
  await open(first)
  await expect(first.page.getByRole('button', { name: /^ARCHIVED/ })).toHaveCount(0)
  await openSession(first.page, 'Tidy the shelves')
  await detail(first.page).getByRole('button', { name: 'ARCHIVE', exact: true }).click()
  await expect(detail(first.page).getByRole('status')).toContainText('Nothing changed in Claude')
  await expect(detail(first.page).getByRole('button', { name: 'UNARCHIVE' })).toBeFocused()
  await expect(rows(first.page)).toHaveCount(0)
  await first.app.close()

  const { page } = await launch({ env })
  await open({ page })
  await expect(rows(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'ARCHIVED (1)' }).click()
  await expect(rows(page)).toHaveCount(1)
  await openSession(page, 'Tidy the shelves')
  await detail(page).getByRole('button', { name: 'UNARCHIVE' }).click()
  await expect(rows(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'CLEAR FILTERS' }).click()
  await expect(rows(page)).toHaveCount(1)
  await detail(page).getByRole('button', { name: 'ARCHIVE', exact: true }).click()
  await expect(rows(page)).toHaveCount(0)
  expect(files()).toEqual(before)

  appendFileSync(transcript, `\n${JSON.stringify({ type: 'user', cwd, timestamp: new Date(Date.now() + 1000).toISOString(), message: { content: 'And the floor' } })}`)
  await page.evaluate(() => window.operator.sessions.refresh())
  await expect(rows(page)).toHaveCount(1)
})

test('refuses to archive a running session', async ({ launch }) => {
  const { page } = await launch({ env: { OPERATOR_DEMO: '1' } })
  await open({ page })
  await page.getByLabel('Status').selectOption('running')
  await rows(page).first().getByRole('button').click()
  await detail(page).getByRole('button', { name: 'ARCHIVE', exact: true }).click()
  await expect(detail(page).getByRole('alert')).toHaveText('This session is still running. Close it in its agent first.')
  await expect(detail(page).getByRole('button', { name: 'ARCHIVE', exact: true })).toBeVisible()
})

test('leaves a damaged notes file alone and says where it is', async ({ launch }, testInfo) => {
  const { env } = claudeIn(testInfo)
  const first = await launch({ env })
  const file = path.join(await userData(first.app), 'meta', 'claude', `${ID}.json`)
  await first.app.close()
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, '{ "tags": [')
  const { page } = await launch({ env })
  await open({ page })
  await openSession(page, 'Tidy the shelves')
  await detail(page).getByLabel('Your notes').fill('my words')
  await expect(detail(page).getByRole('alert')).toContainText("Couldn't save: this session's notes file is damaged")
  await expect(detail(page).getByRole('alert')).toContainText(file)
  await expect(detail(page).getByLabel('Your notes')).toHaveValue('my words')
  expect(readFileSync(file, 'utf8')).toBe('{ "tags": [')
})

test('shows a session folder and its files, and says when they have gone', async ({ launch }, testInfo) => {
  const { cwd, env } = claudeIn(testInfo)
  const { app, page } = await launch({ env })
  await app.evaluate(({ shell }) => {
    const shown: string[] = []
    Object.assign(globalThis, { shown })
    shell.showItemInFolder = (file) => { shown.push(file) }
  })
  const shown = () => app.evaluate(() => (globalThis as unknown as { shown: string[] }).shown)
  await open({ page })
  await openSession(page, 'Tidy the shelves')
  await detail(page).getByRole('button', { name: 'SHOW IN FOLDER', exact: true }).click()
  await expect.poll(shown).toEqual([cwd])
  await detail(page).getByRole('button', { name: /kept\.ts/ }).click()
  await expect.poll(shown).toEqual([cwd, path.join(cwd, 'src', 'kept.ts')])
  await detail(page).getByRole('button', { name: /deleted\.ts/ }).click()
  await expect(detail(page)).toContainText('That file no longer exists.')
  await expect(detail(page).locator('code')).toContainText('claude --resume')

  await page.keyboard.press('Escape')
  await expect(rows(page).first()).not.toContainText('folder gone')
  rmSync(cwd, { recursive: true })
  await page.getByRole('navigation').getByRole('button', { name: 'RAIN' }).click()
  await open({ page })
  // The list says so before the session is opened.
  await expect(rows(page).first()).toContainText('folder gone')
  await openSession(page, 'Tidy the shelves')
  await expect(detail(page)).toContainText('The folder it ran in no longer exists')
  await expect(detail(page).locator('code')).toHaveCount(0)
  await expect(detail(page).getByRole('button', { name: 'SHOW IN FOLDER', exact: true })).toHaveCount(0)
  expect(existsSync(cwd)).toBe(false)
  expect(await shown()).toHaveLength(2)
})

test('a second copy with the same data gives way to the first', async ({ launch }) => {
  const { app, page } = await launch()
  const second = spawn(await app.evaluate(() => process.execPath), ['.', '--no-sandbox', `--user-data-dir=${await userData(app)}`], { stdio: 'ignore' })
  expect(await once(second, 'exit')).toEqual([0, null])
  await expect(page.getByRole('navigation')).toBeVisible()
})
