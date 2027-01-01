import { readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './app'

const goTo = (page: Page, label: string) => page.getByRole('navigation').getByRole('button', { name: label }).click()
const accent = (page: Page) => page.evaluate(() => document.documentElement.style.getPropertyValue('--op-accent'))
const json = async (file: string) => JSON.parse(await readFile(file, 'utf8'))

test('a change in the file shows in the window, and one in Settings is in the file', async ({ launch }) => {
  const { page, configFile } = await launch()
  await goTo(page, 'SETTINGS')
  await expect(page.getByText(configFile)).toBeVisible()
  await writeFile(configFile, '{ "accent": "#ffb000", "background": "#0c0700", "glow": 20 }')
  await expect.poll(() => accent(page)).toBe('#ffb000')
  await expect(page.getByRole('button', { name: 'Amber' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('Glow')).toHaveValue('20')
  await page.getByRole('button', { name: 'Ice', exact: true }).click()
  await expect.poll(() => json(configFile)).toEqual({ accent: '#5ce1ff', background: '#02080c', glow: 20 })
})

test('says what is wrong with the file, and stops when it is right', async ({ launch }) => {
  const { page, configFile } = await launch()
  await goTo(page, 'SETTINGS')
  const problems = page.getByRole('list', { name: 'Problems in the config file' })
  await writeFile(configFile, '{\n  "rainSpeed": "fast",\n  "rainSpede": 140\n}')
  await expect(problems).toContainText('rainSpeed is "fast". It takes a number from 20 to 220, so 100 is in use.')
  await expect(problems).toContainText('Operator has no setting called rainSpede.')
  await page.getByRole('alert').getByRole('button', { name: 'SHOW' }).click()
  await expect(page.locator('#config-file')).toBeFocused()

  await writeFile(configFile, '{\n  "rainSpeed": 140,\n}')
  await expect(page.getByRole('alert')).toContainText('config.json has a mistake on line 2, so your last good settings are in use.')
  // What was wrong with the values before says nothing about the file as it is now.
  await expect(problems.getByRole('listitem')).toHaveCount(1)
  await expect(problems).toContainText('a mistake on line 2')
  await expect(page.getByLabel('Rain speed')).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Amber' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'PLAY THE START-UP AGAIN' })).toBeEnabled()

  await writeFile(configFile, '{ "rainSpeed": 140 }')
  await expect(page.getByRole('alert')).toBeHidden()
  await expect(problems).toBeHidden()
  await expect(page.getByLabel('Rain speed')).toHaveValue('140')
  await expect(page.getByLabel('Rain speed')).toBeEnabled()
})

test('a plugin setting that arrives late leaves what was typed since', async ({ launch }) => {
  const { page } = await launch({ env: { OPERATOR_DEMO: '1' } })
  await goTo(page, 'PLUGINS')
  await page.getByRole('group', { name: 'Demo CLI' }).getByText('Settings', { exact: true }).click()
  const input = page.getByLabel('Title prefix')
  const save = (titlePrefix: string) => page.evaluate((value) => window.operator.plugins.saveSettings('demo/cli', { titlePrefix: value }), titlePrefix)
  // Nothing typed: it follows.
  await save('FIRST')
  await expect(input).toHaveValue('FIRST')
  await input.fill('TYPED')
  await save('SECOND')
  // The plugin has restarted, and the window has been told, once its sessions carry the new setting.
  await expect.poll(() => page.evaluate(() => window.operator.sessions.list().then((list) => list.some(({ displayTitle }) => displayTitle.startsWith('SECOND '))))).toBe(true)
  await expect(input).toHaveValue('TYPED')
})

test('switches and restarts only the plugins that changed in the file', async ({ launch }) => {
  const { app, page, configFile } = await launch({ env: { OPERATOR_DEMO: '1' } })
  const pid = (id: string) => app.evaluate(({ app }, name) => app.getAppMetrics().find((one) => one.name === name)?.pid, `Operator plugin: ${id}`)
  const titles = () => page.evaluate(() => window.operator.sessions.list().then((list) => list.map(({ displayTitle }) => displayTitle)))
  await expect.poll(async () => (await titles()).length).toBe(24)
  const [claude, demo] = [await pid('claude'), await pid('demo')]
  await writeFile(configFile, '{ "plugins": { "settings": { "demo/cli": { "titlePrefix": "FILE" } } } }')
  await expect.poll(async () => (await titles()).some((title) => title.startsWith('FILE '))).toBe(true)
  expect(await pid('demo')).not.toBe(demo)
  await writeFile(configFile, '{ "plugins": { "off": ["demo"] } }')
  await expect.poll(async () => (await titles()).length).toBe(0)
  await expect.poll(() => pid('demo')).toBeUndefined()
  expect(claude).toBeDefined()
  expect(await pid('claude')).toBe(claude)
})

test('reset asks first, and keeps the old file', async ({ launch }) => {
  const { page, configFile } = await launch()
  await writeFile(configFile, '{ "accent": "#ffb000" }')
  await expect.poll(() => accent(page)).toBe('#ffb000')
  await goTo(page, 'SETTINGS')
  await page.getByRole('button', { name: 'RESET EVERYTHING' }).click()
  await page.getByRole('button', { name: 'CANCEL' }).click()
  expect(await json(configFile)).toEqual({ accent: '#ffb000' })
  await page.getByRole('button', { name: 'RESET EVERYTHING' }).click()
  await page.getByRole('button', { name: 'RESET', exact: true }).click()
  await expect.poll(() => accent(page)).toBe('#00ff41')
  expect(await json(path.join(path.dirname(configFile), 'config.backup.json'))).toEqual({ accent: '#ffb000' })
})

test('settings from before there was a config file carry over', async ({ launch }) => {
  const first = await launch()
  await first.app.close()
  const userData = path.join(path.dirname(first.configFile), '..')
  await Promise.all([first.configFile, path.join(userData, 'state.json')].map((file) => rm(file)))
  await writeFile(path.join(userData, 'settings.json'), JSON.stringify({ accent: '#ffb000', background: '#0c0700', glow: 60, agentOrder: ['claude'] }))
  await writeFile(path.join(userData, 'plugins.json'), JSON.stringify({ disabled: ['claude/cli'], values: {} }))
  const { page, configFile } = await launch()
  expect(await accent(page)).toBe('#ffb000')
  expect(await json(configFile)).toEqual({
    $schema: './config.schema.json', accent: '#ffb000', background: '#0c0700', plugins: { off: ['claude/cli'] },
  })
})
