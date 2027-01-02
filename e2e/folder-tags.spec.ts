import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import type { ElectronApplication, Page } from '@playwright/test'
import { shortenHome } from '../core/auto-tags'
import { expect, resize, test } from './app'

const rows = (page: Page) => page.getByRole('list', { name: 'Sessions' }).getByRole('listitem')
const go = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name }).click()
const json = async (file: string) => JSON.parse(await readFile(file, 'utf8')) as unknown

/** One Claude Code session in each of these folders, called after its folder. */
function claudeIn(root: string, folders: string[]) {
  const dir = path.join(root, 'claude')
  folders.forEach((folder, index) => {
    const cwd = path.join(root, folder)
    const project = path.join(dir, 'projects', `-${index}`)
    mkdirSync(cwd, { recursive: true })
    mkdirSync(project, { recursive: true })
    writeFileSync(path.join(project, `00000000-0000-4000-8000-00000000000${index}.jsonl`),
      JSON.stringify({ type: 'user', cwd, timestamp: '2026-01-01T00:00:01.000Z', message: { content: `Work in ${folder}` } }))
  })
  return { CLAUDE_CONFIG_DIR: dir }
}

/** Answers the system's folder window, which a test can't click. */
const choose = (app: ElectronApplication, folder: string | null) => app.evaluate(({ dialog }, chosen) => {
  dialog.showOpenDialog = (() => Promise.resolve({ canceled: chosen === null, filePaths: chosen === null ? [] : [chosen] })) as typeof dialog.showOpenDialog
}, folder)

/** Every file under a folder with what is in it. */
const contents = (folder: string) => readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
  .map((entry) => path.join(entry.parentPath, entry.name)).sort()
  .map((file) => `${file} ${createHash('sha256').update(readFileSync(file)).digest('hex')}`)

test('a rule made in Settings tags the sessions of its folder, and takes the tags back', async ({ launch }, testInfo) => {
  const root = testInfo.outputPath('work')
  const { app, page, configFile } = await launch({ env: claudeIn(root, ['client/site', 'client-two', 'home']) })
  await resize({ app, page }, 1300)
  await go(page, 'SESSIONS')
  await rows(page).filter({ hasText: 'Work in client/site' }).getByRole('button').click()
  const detail = page.getByRole('complementary')
  await detail.getByLabel('Add a tag').fill('mine')
  await detail.getByLabel('Add a tag').press('Enter')

  await go(page, 'SETTINGS')
  const section = page.locator('#folder-tags')
  await choose(app, null)
  await section.getByRole('button', { name: 'ADD A FOLDER' }).click()
  await expect(section.getByRole('button', { name: 'ADD A FOLDER' })).toBeVisible()
  const chosen = path.join(root, 'client')
  await choose(app, chosen)
  // Under the home folder it is written with ~, which depends on where the tests run.
  const client = shortenHome(chosen, { platform: process.platform, home: homedir() })
  await section.getByRole('button', { name: 'ADD A FOLDER' }).click()
  await section.getByLabel(`Tags for ${client}`).press('Enter')
  await expect(section.getByRole('alert')).toContainText('type at least one tag')
  await section.getByLabel(`Tags for ${client}`).fill('paid, mine')
  await section.getByRole('button', { name: 'ADD', exact: true }).click()
  await expect(section.getByRole('listitem')).toContainText('#paid')
  expect((await section.getByRole('button', { name: 'ADD A FOLDER' }).boundingBox())!.y).toBeLessThan((await section.getByRole('listitem').boundingBox())!.y)
  await expect.poll(() => json(configFile)).toMatchObject({ autoTags: [{ folder: client, tags: ['paid', 'mine'] }] })

  await go(page, 'SESSIONS')
  await page.getByRole('searchbox').fill('paid')
  await expect(rows(page)).toHaveCount(1)
  await expect(rows(page)).toContainText('#paid (from its folder)')
  await expect(rows(page)).not.toContainText('#mine (from its folder)')
  await rows(page).getByRole('button').click()
  await expect(detail.getByRole('list', { name: 'Tags from its folder' })).toHaveText('#paid (from its folder)')
  await expect(detail.getByRole('list', { name: 'Tags from its folder' }).getByRole('button')).toHaveCount(0)
  await expect(detail.getByRole('list', { name: 'Your tags' })).toContainText('#mine')
  await page.getByRole('searchbox').fill('')
  await page.getByRole('group', { name: 'Your tags' }).getByRole('button', { name: '#paid' }).click()
  await expect(rows(page)).toHaveCount(1)

  await go(page, 'SETTINGS')
  await section.getByRole('button', { name: `Remove the rule for ${client}` }).click()
  await expect(section.getByRole('listitem')).toHaveCount(0)
  await go(page, 'SESSIONS')
  await page.getByRole('searchbox').fill('client/site')
  await expect(rows(page)).toContainText('#mine')
  await expect(rows(page)).not.toContainText('#paid')
})

test('a rule typed into config.json works without a restart, and one without its folder is kept', async ({ launch }, testInfo) => {
  const root = testInfo.outputPath('work')
  const { page, configFile } = await launch({ env: claudeIn(root, ['client/site', 'home']) })
  await go(page, 'SESSIONS')
  await expect(rows(page)).toHaveCount(2)
  const gone = path.join(root, 'moved-away')
  const rules = [{ folder: path.join(root, 'client'), tags: ['paid'] }, { folder: gone, tags: ['old'] }]
  await writeFile(configFile, JSON.stringify({ autoTags: rules }))
  await expect(rows(page).filter({ hasText: '#paid' })).toHaveCount(1)
  await go(page, 'SETTINGS')
  const listed = page.locator('#folder-tags').getByRole('listitem')
  await expect(listed.filter({ hasText: 'moved-away' })).toContainText('NOT FOUND')
  await expect(listed.filter({ hasText: 'client' })).not.toContainText('NOT FOUND')
  expect(await json(configFile)).toEqual({ autoTags: rules })
})

test('CLEAR deletes what was added to one agent\'s sessions or to all, and nothing of the agents\'', async ({ launch }, testInfo) => {
  const root = testInfo.outputPath('work')
  const copilot = path.join(root, 'copilot')
  cpSync('plugins/copilot/__fixtures__', copilot, { recursive: true })
  const env = { ...claudeIn(root, ['client', 'home']), COPILOT_HOME: copilot }
  const before = [...contents(env.CLAUDE_CONFIG_DIR), ...contents(copilot)]
  const { app, page, configFile } = await launch({ env })
  await resize({ app, page }, 1300)
  await writeFile(configFile, JSON.stringify({ autoTags: [{ folder: path.join(root, 'client'), tags: ['paid'] }] }))
  await go(page, 'SESSIONS')
  await expect(rows(page).filter({ hasText: '#paid' })).toHaveCount(1)
  // Each agent's sessions come when its own plugin has read them.
  await expect.poll(() => page.evaluate(async () => {
    const agents = (await window.operator.sessions.list()).map(({ agent }) => agent)
    return [agents.filter((agent) => agent === 'claude').length > 1, agents.includes('copilot')]
  })).toEqual([true, true])
  const tagged = await page.evaluate(async () => {
    const sessions = await window.operator.sessions.list()
    const some = [...sessions.filter(({ agent }) => agent === 'claude').slice(0, 2), ...sessions.filter(({ agent }) => agent === 'copilot').slice(0, 1)]
    for (const { key } of some) await window.operator.sessions.setMeta(key, { tags: ['own'], notes: 'to delete' })
    return some.length
  })
  expect(tagged).toBe(3)

  await go(page, 'SETTINGS')
  const section = page.locator('#kept-notes')
  const folder = await app.evaluate(({ app, shell }) => {
    shell.openPath = (opened) => { (globalThis as { opened?: string }).opened = opened; return Promise.resolve('') }
    return app.getPath('userData')
  })
  await section.getByRole('button', { name: 'SHOW FOLDER' }).click()
  await expect.poll(() => app.evaluate(() => (globalThis as { opened?: string }).opened)).toBe(path.join(folder, 'meta'))
  await expect(section).toContainText('On 3 sessions.')

  const dialog = page.getByRole('dialog')
  await section.getByRole('button', { name: 'Clear Claude' }).click()
  await expect(dialog).toContainText("This deletes your tags, notes, pins and names for 2 sessions. It can't be undone. Those you archived show again. The sessions themselves aren't touched")
  await expect(dialog.getByRole('button', { name: 'CANCEL' })).toBeFocused()
  await dialog.getByRole('button', { name: 'CANCEL' }).click()
  await expect(section).toContainText('On 3 sessions.')
  await section.getByRole('button', { name: 'Clear Claude' }).click()
  await dialog.getByRole('button', { name: 'CLEAR' }).click()
  await expect(section).toContainText('On 1 session.')
  await go(page, 'SESSIONS')
  await expect(rows(page).filter({ hasText: '#own' })).toHaveCount(1)
  await expect(rows(page).filter({ hasText: '#paid' })).toHaveCount(1)

  await go(page, 'SETTINGS')
  await section.getByRole('button', { name: 'CLEAR', exact: true }).click()
  await dialog.getByRole('button', { name: 'CLEAR' }).click()
  await expect(section).toContainText('None yet.')
  await expect(section.getByRole('button', { name: 'CLEAR', exact: true })).toBeDisabled()
  expect(contents(path.join(folder, 'meta'))).toEqual([])
  expect([...contents(env.CLAUDE_CONFIG_DIR), ...contents(copilot)]).toEqual(before)
  expect(existsSync(configFile)).toBe(true)
})
