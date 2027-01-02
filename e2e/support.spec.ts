import { mkdirSync } from 'node:fs'
import path from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './app'

const openPlugins = (page: Page) => page.getByRole('navigation').getByRole('button', { name: 'PLUGINS' }).click()
const others = (page: Page) => page.getByRole('list', { name: 'Other agents' }).getByRole('listitem')

test('says it does not know an agent, and finds one that has a plugin', async ({ launch }) => {
  const { page } = await launch()
  await openPlugins(page)
  await page.getByLabel('Find an agent').fill('Nonesuch 9')
  await expect(page.getByText("Operator doesn't know this one")).toBeVisible()
  await expect(page.getByRole('button', { name: 'ASK FOR IT' })).toBeVisible()
  await expect(others(page)).toHaveCount(0)
  await page.getByLabel('Find an agent').fill('copilot')
  await expect(others(page)).toHaveText(/Copilot CLI.*This one has a plugin/)
  await page.getByLabel('Find an agent').fill('gemini')
  await expect(others(page)).toHaveText(/Gemini CLI.*NOT YET/)
})

test('puts an agent that is on this computer first, and every empty screen names it', async ({ launch }, testInfo) => {
  const home = testInfo.outputPath('home')
  mkdirSync(path.join(home, '.gemini'), { recursive: true })
  const { page } = await launch({ env: { HOME: home, USERPROFILE: home } })
  const says = "Gemini CLI: Found on this computer. Operator can't watch it yet."
  for (const screen of ['RAIN', 'SESSIONS']) {
    await page.getByRole('navigation').getByRole('button', { name: screen }).click()
    await expect(page.getByRole('listitem').filter({ hasText: says })).toBeVisible()
    await expect(page.getByText('Not found on this computer').first()).toBeVisible()
  }
  await openPlugins(page)
  await expect(others(page).first()).toHaveText(/Gemini CLI.*FOUND ON THIS COMPUTER.*NOT YET/)
})

test('CHECK AGAIN says it is still missing, then finds it', async ({ launch }, testInfo) => {
  const dir = testInfo.outputPath('claude')
  const { page } = await launch({ env: { CLAUDE_CONFIG_DIR: dir } })
  await openPlugins(page)
  const platform = page.getByRole('group', { name: 'Claude Code' })
  await platform.getByRole('button', { name: 'CHECK AGAIN' }).click()
  await expect(platform).toContainText("It still isn't there")
  mkdirSync(path.join(dir, 'projects'), { recursive: true })
  await platform.getByRole('button', { name: 'CHECK AGAIN' }).click()
  await expect(platform).toContainText('READY')
})

test('labels a platform that has limits', async ({ launch }) => {
  const { page } = await launch({ env: { OPERATOR_DEMO: '1' } })
  await openPlugins(page)
  await expect(page.getByRole('group', { name: 'Demo desktop' })).toContainText(/LIMITED.*READY/)
  await page.getByRole('button', { name: "LIMITED: what Demo desktop can't show" }).click()
  await expect(page.getByRole('region', { name: 'LIMITS' })).toContainText('It only names sessions')
  await expect(page.getByRole('region', { name: 'LIMITS' })).toBeFocused()
})
