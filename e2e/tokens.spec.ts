import { writeFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { addDays, localDay } from '../core/stats'
import { expect, test } from './app'
import { claudeFolder, type Turn } from './claude-folder'

const open = (page: Page, label = 'TOKENS') => page.getByRole('navigation').getByRole('button', { name: label }).click()
const settled = (page: Page) => expect(page.locator('[data-rain]')).toHaveAttribute('data-rain', 'settled')
const tile = (page: Page, name: string) => page.locator('dl > div').filter({ has: page.getByText(name, { exact: true }) }).locator('b')
const range = (page: Page, name: string) => page.getByRole('group', { name: 'Range' }).getByRole('button', { name, exact: true }).click()

const today = localDay(Date.now())
const turn = (daysAgo: number, output: number): Turn => ({ day: addDays(today, -daysAgo), input: 1000, output })

test('adds up the range that was chosen', async ({ launch }, testInfo) => {
  const dir = claudeFolder(testInfo.outputPath('claude'), [
    { cwd: '/home/dev/harbour', turns: [turn(0, 100), turn(3, 200)] },
    { cwd: '/home/dev/lantern', turns: [turn(20, 300)] },
    { cwd: '/home/dev/lantern', turns: [turn(200, 400)] },
  ])
  const { page } = await launch({ env: { CLAUDE_CONFIG_DIR: dir } })
  await open(page)
  await settled(page)
  for (const [name, output, input] of [['1M', '600', '3K'], ['1W', '300', '2K'], ['ALL', '1K', '4K'], ['1D', '100', '1K']]) {
    await range(page, name)
    await expect(tile(page, 'Output')).toHaveText(output)
    await expect(tile(page, 'Input')).toHaveText(input)
  }
  // One day is no chart.
  await expect(page.locator('[data-chart]')).toHaveCount(0)
  await range(page, 'ALL')
  await expect(page.locator('#projects li')).toHaveText([/lantern.*700/, /harbour.*300/])
  await page.getByText('SHOW AS A TABLE').click()
  await expect(page.locator('details tbody tr')).toHaveCount(4)
})

test('shows what the sessions cost, unless that is switched off', async ({ launch }) => {
  const { page, configFile } = await launch({ env: { OPERATOR_DEMO: '1' } })
  await open(page)
  await settled(page)
  await expect(tile(page, 'Cost')).toHaveText(/^\$/)
  // Every fifth demo session gives no cost, and the tenth no tokens at all.
  await expect(page.getByText(/^from \d+ of 24 sessions$/).first()).toBeVisible()
  await writeFile(configFile, '{ "showCost": false }')
  await expect(tile(page, 'Cost')).toHaveCount(0)
  expect(await page.locator('main').innerText()).not.toContain('$')
})

test('the chart follows a change of colours at once', async ({ launch }) => {
  const { page, configFile } = await launch({ env: { OPERATOR_DEMO: '1' } })
  await open(page)
  await settled(page)
  const bar = page.locator('[data-chart] .recharts-bar-rectangle path').first()
  const before = (await bar.getAttribute('fill'))!
  await writeFile(configFile, '{ "accent": "#ffb000", "background": "#0c0700" }')
  await expect(bar).toHaveAttribute('fill', /^#/)
  await expect(bar).not.toHaveAttribute('fill', before)
})

test("a model's stream leads to its bar", async ({ launch }) => {
  const { page } = await launch({ env: { OPERATOR_DEMO: '1' } })
  await open(page)
  await settled(page)
  await page.getByRole('toolbar', { name: 'Streams on this screen' }).getByRole('button', { name: 'Model demo-large' }).first().click()
  await expect(page.locator('[id="model-demo-large"]')).toBeFocused()
})
