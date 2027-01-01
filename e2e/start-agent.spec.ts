import { writeFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { localDay } from '../core/stats'
import { expect, test } from './app'
import { claudeFolder } from './claude-folder'

const open = (page: Page, label: string) => page.getByRole('navigation').getByRole('button', { name: label }).click()
const settled = (page: Page) => expect(page.locator('[data-rain]')).toHaveAttribute('data-rain', 'settled')
const agent = (page: Page) => page.getByRole('combobox', { name: 'Agent' })
const SCREENS = ['SESSIONS', 'TOKENS', 'ACTIVITY']

test('screens start with the agent from Settings, and a link opens any session', async ({ launch }, testInfo) => {
  const dir = claudeFolder(testInfo.outputPath('claude'), [{ cwd: '/home/dev/harbour', title: 'harbour', turns: [{ day: localDay(Date.now()), input: 1, output: 1 }] }])
  const { page, configFile } = await launch({ env: { OPERATOR_DEMO: '1', CLAUDE_CONFIG_DIR: dir } })
  await open(page, 'SETTINGS')
  await settled(page)
  const setting = page.getByRole('group', { name: 'SESSIONS, TOKENS and ACTIVITY start with' })
  await expect(setting.getByRole('button', { name: 'Every agent' })).toHaveAttribute('aria-pressed', 'true')
  await setting.getByRole('button', { name: 'Demo agent' }).click()
  for (const label of SCREENS) {
    await open(page, label)
    await expect(agent(page)).toHaveValue('demo')
  }
  // Free to change, without changing the setting.
  await agent(page).selectOption('')
  await open(page, 'SESSIONS')
  await expect(agent(page)).toHaveValue('demo')
  await settled(page)
  await page.getByRole('searchbox').fill('harbour no such')
  await page.getByRole('button', { name: 'CLEAR FILTERS' }).click()
  await expect(agent(page)).toHaveValue('')

  await open(page, 'RAIN')
  await settled(page)
  await page.getByRole('button', { name: 'MONITORS' }).press('Enter')
  await expect(page.locator('[data-layout="monitors"][data-gliding="false"]')).toBeVisible()
  await page.getByRole('toolbar', { name: 'Sessions' }).locator('[data-key^="claude:"]').first().press('Enter')
  await expect(page.getByRole('complementary', { name: 'harbour' })).toBeVisible()

  await writeFile(configFile, '{ "startAgent": "nobody" }')
  for (const label of SCREENS) {
    await open(page, label)
    await expect(agent(page)).toHaveValue('')
  }
})
