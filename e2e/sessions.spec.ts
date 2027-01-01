import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { ElectronApplication, Page } from '@playwright/test'
import { expect, resize, test } from './app'

const demo = { env: { OPERATOR_DEMO: '1' } }
const rows = (page: Page) => page.getByRole('list', { name: 'Sessions' }).getByRole('listitem')
const open = (page: Page) => page.getByRole('navigation').getByRole('button', { name: 'SESSIONS' }).click()
const skipRain = (page: Page) => expect(page.locator('[data-rain]')).toHaveAttribute('data-rain', 'settled')
const pidOf = (app: ElectronApplication, plugin: string) =>
  app.evaluate(({ app }, name) => app.getAppMetrics().find((metric) => metric.name === `Operator plugin: ${name}`)!.pid, plugin)

test('lists sessions 20 at a time, running ones first, and filters them', async ({ launch }) => {
  const { page } = await launch(demo)
  await open(page)
  await expect(rows(page)).toHaveCount(20)
  await expect(page.getByText('6 running · 24 all')).toBeVisible()
  for (const at of [0, 5]) await expect(rows(page).nth(at)).toContainText('RUNNING')
  await skipRain(page)
  await page.getByRole('button', { name: 'OLDER', exact: true }).click()
  await expect(rows(page)).toHaveCount(4)

  await page.getByLabel('Status').selectOption('running')
  await expect(rows(page)).toHaveCount(6)
  await expect(rows(page).filter({ hasText: 'RUNNING' })).toHaveCount(6)
  await page.getByRole('searchbox').fill('no such (session')
  await expect(rows(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'CLEAR FILTERS' }).click()
  await expect(rows(page)).toHaveCount(20)
  // Only one agent has sessions here, on two platforms.
  await expect(page.getByRole('combobox', { name: 'Agent' })).toHaveCount(0)
  await expect(page.getByRole('combobox', { name: 'Platform' })).toBeVisible()
})

test('opens a session, keeps it open through a refresh, and closes it with Escape', async ({ launch }) => {
  const launched = await launch(demo)
  const { page } = launched
  await resize(launched, 1300)
  await open(page)
  await skipRain(page)
  await page.getByRole('searchbox').fill('login')
  const row = rows(page).first().getByRole('button')
  await row.click()
  const detail = page.getByRole('complementary', { name: 'Fix login redirect' })
  await expect(detail).toContainText('Prompts')
  await page.evaluate(() => window.operator.sessions.refresh())
  await expect(row).toHaveAttribute('aria-expanded', 'true')
  await expect(detail).toContainText('Prompts')
  await expect(detail).toBeFocused()

  // In the search box, Escape first clears the text.
  await page.getByRole('searchbox').press('Escape')
  await expect(page.getByRole('searchbox')).toHaveValue('')
  await expect(detail).toBeVisible()
  // With its row on another page, the list takes the focus instead.
  await page.getByRole('button', { name: 'OLDER', exact: true }).press('Enter')
  await expect(page.getByRole('button', { name: 'OLDER', exact: true })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(detail).toHaveCount(0)
  await expect(page.locator('[data-list]')).toBeFocused()

  await page.getByRole('searchbox').fill('login')
  await row.click()
  await page.keyboard.press('Escape')
  await expect(detail).toHaveCount(0)
  await expect(row).toBeFocused()
})

test('tags each session, and copies the command that continues it', async ({ launch }) => {
  const { app, page } = await launch(demo)
  await open(page)
  await skipRain(page)
  await page.getByRole('searchbox').fill('login')
  await expect(rows(page).first()).toContainText('DEMO AGENT')
  await rows(page).first().getByRole('button').click()
  const detail = page.getByRole('complementary')
  await expect(detail).toContainText('DEMO AGENT')
  const command = (await detail.locator('code').innerText()).trim()
  expect(command).toMatch(/^demo-agent --continue demo-\d\d$/)
  await detail.getByRole('button', { name: 'COPY', exact: true }).click()
  await expect(detail.getByRole('button', { name: 'COPIED' })).toBeVisible()
  expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe(command)
  await expect(detail.getByRole('button', { name: 'COPY', exact: true })).toBeVisible()
})

test("marks a stopped plugin's sessions as stale", async ({ launch }) => {
  const { app, page } = await launch(demo)
  await open(page)
  await expect(rows(page)).toHaveCount(20)
  process.kill(await pidOf(app, 'demo'), 'SIGKILL')
  await expect(rows(page).filter({ hasText: 'STALE' })).toHaveCount(20)
})

test('a stream opens its session', async ({ launch }) => {
  const { page } = await launch(demo)
  await open(page)
  await skipRain(page)
  await page.getByRole('toolbar', { name: 'Streams on this screen' }).getByRole('button').first().click()
  await expect(page.getByRole('complementary')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('complementary')).toHaveCount(0)
})

test('says what was looked for when there are no sessions', async ({ launch }) => {
  const { page } = await launch()
  await open(page)
  await expect(page.getByRole('heading', { name: 'No sessions yet' })).toBeVisible()
  await expect(page.getByText('It looked in').first()).toBeVisible()
})

test('shows Claude Code sessions, with their prompts as plain text', async ({ launch }, testInfo) => {
  const dir = testInfo.outputPath('claude')
  const project = path.join(dir, 'projects', '-home-dev-project')
  mkdirSync(project, { recursive: true })
  const file = (n: number) => path.join(project, `00000000-0000-4000-8000-00000000000${n}.jsonl`)
  cpSync('plugins/claude/__fixtures__/basic.jsonl', file(1))
  cpSync('plugins/claude/__fixtures__/compaction.jsonl', file(2))
  writeFileSync(file(3), [
    { type: 'custom-title', customTitle: 'Odd prompt' },
    { type: 'user', timestamp: '2026-01-01T00:00:01.000Z', message: { content: '<img src=x onerror="window.broken=1">' } },
  ].map((line) => JSON.stringify(line)).join('\n'))
  mkdirSync(path.join(dir, 'sessions'))
  writeFileSync(path.join(dir, 'sessions', 'one.json'), JSON.stringify({ pid: process.pid, sessionId: '00000000-0000-4000-8000-000000000001' }))
  const { page } = await launch({ env: { CLAUDE_CONFIG_DIR: dir } })
  await open(page)
  await skipRain(page)
  await expect(rows(page)).toHaveCount(3)
  await expect(rows(page).first()).toContainText('Renamed')
  await expect(rows(page).first()).toContainText('RUNNING')
  await expect(rows(page).first()).toContainText('CLAUDE')

  const detail = page.getByRole('complementary')
  await rows(page).filter({ hasText: 'big task' }).getByRole('button').click()
  await expect(detail).toContainText('shortened to make room: 1×')
  await rows(page).filter({ hasText: 'Odd prompt' }).getByRole('button').click()
  await expect(detail).toContainText('<img src=x onerror=')
  await expect(detail).toContainText('did not record how much context')
  await expect(detail.locator('img')).toHaveCount(0)

  // Gone from disk while it is open.
  rmSync(file(3))
  await page.evaluate(() => window.operator.sessions.refresh())
  await expect(rows(page)).toHaveCount(2)
  await expect(detail).toContainText('This session is no longer on disk.')
})

test('shows Copilot sessions beside those of other agents', async ({ launch }, testInfo) => {
  const dir = testInfo.outputPath('copilot')
  cpSync('plugins/copilot/__fixtures__', dir, { recursive: true })
  // Its folder has to exist for it to be carried on.
  const workspace = path.join(dir, 'session-state', 'measured', 'workspace.yaml')
  writeFileSync(workspace, readFileSync(workspace, 'utf8').replaceAll('/home/dev/project', dir))
  writeFileSync(path.join(dir, 'session-state', 'measured', `inuse.${process.pid}.lock`), String(process.pid))
  const project = path.join(testInfo.outputPath('claude'), 'projects', '-home-dev-project')
  mkdirSync(project, { recursive: true })
  cpSync('plugins/claude/__fixtures__/basic.jsonl', path.join(project, '00000000-0000-4000-8000-000000000001.jsonl'))
  const { page } = await launch({ env: { COPILOT_HOME: dir, CLAUDE_CONFIG_DIR: testInfo.outputPath('claude') } })
  const inRain = (key: string) => page.getByRole('toolbar', { name: 'Sessions' }).locator(`[data-key="${key}"]`)
  // One stream each for the session, its tools, its files and its skill. Its subagent finished long ago.
  await expect(inRain('copilot:measured')).toHaveCount(4)
  await expect(inRain('claude:00000000-0000-4000-8000-000000000001').first()).toBeAttached()
  await open(page)
  await skipRain(page)
  await expect(rows(page)).toHaveCount(9)
  await expect(rows(page).filter({ hasText: 'CLAUDE' })).toHaveCount(1)
  const box = rows(page).filter({ hasText: 'Box: a start' })
  for (const text of ['RUNNING', 'GITHUB COPILOT', 'VS CODE', 'CLI']) await expect(box).toContainText(text)
  await box.getByRole('button').click()
  const detail = page.getByRole('complementary')
  await expect(detail).toContainText('copilot --resume=measured')
  await expect(detail).toContainText('48K of 128K tokens')
  await expect(detail).toContainText('explore: Look around')
})

test("never shows one session's detail under another's title", async ({ launch }) => {
  const launched = await launch(demo)
  const { app, page } = launched
  await resize(launched, 1300)
  await open(page)
  await skipRain(page)
  // Answers for the first session asked about are late.
  await app.evaluate(({ ipcMain }) => {
    let first: string | undefined
    const answer = (prompt: string) => ({ userMessages: [{ content: prompt }], tokenHistory: [], compactions: [], filesModified: [] })
    ipcMain.removeHandler('sessions.detail')
    ipcMain.handle('sessions.detail', async (_event, key: string) => {
      first ??= key
      if (key === first) await new Promise((resolve) => setTimeout(resolve, 500))
      return answer(`prompt of ${key}`)
    })
  })
  const detail = page.getByRole('complementary')
  await rows(page).nth(0).getByRole('button').click()
  await expect(detail).toContainText('Reading the session')
  await rows(page).nth(1).getByRole('button').click()
  await expect(detail).toContainText('prompt of demo:')
  const shown = await detail.innerText()
  await page.waitForTimeout(700)
  expect(await detail.innerText()).toBe(shown)
})

test('reads the detail again once its plugin is back', async ({ launch }) => {
  const { app, page } = await launch(demo)
  await open(page)
  await skipRain(page)
  process.kill(await pidOf(app, 'demo'), 'SIGKILL')
  await expect(rows(page).first()).toContainText('STALE')
  await rows(page).first().getByRole('button').click()
  await expect(page.getByRole('complementary')).toContainText('ERROR')
  await expect(page.getByRole('complementary')).toContainText('Prompts')
  await expect(page.getByRole('complementary')).not.toContainText('ERROR')
})
