import { readdirSync, readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import type { Page } from '@playwright/test'
import { formatDay } from '../core/format'
import { addDays, localDay } from '../core/stats'
import { expect, test } from './app'
import { claudeFolder, transcriptOf } from './claude-folder'

const open = (page: Page, label = 'ACTIVITY') => page.getByRole('navigation').getByRole('button', { name: label }).click()
const settled = (page: Page) => expect(page.locator('[data-rain]')).toHaveAttribute('data-rain', 'settled')
const calendar = (page: Page) => page.getByRole('group', { name: 'Sessions per day' })
const listed = (page: Page) => page.locator('#day li')

const today = localDay(Date.now())
const ago = (days: number) => addDays(today, -days)
const on = (title: string, ...days: number[]) =>
  ({ cwd: `/home/dev/${title}`, title, turns: days.map((day) => ({ day: ago(day), input: 10, output: 1 })) })

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  test(`a day lists as many sessions as its label says, with motion ${reducedMotion}`, async ({ launch }, testInfo) => {
    const dir = claudeFolder(testInfo.outputPath('claude'), [on('harbour', 9, 2), on('lantern', 9), on('copper', 16)])
    const { page } = await launch({ env: { CLAUDE_CONFIG_DIR: dir } })
    await page.emulateMedia({ reducedMotion })
    await open(page)
    await settled(page)
    // The latest day with anything in it, until one is chosen.
    await expect(page.getByRole('status')).toHaveText(`${formatDay(ago(2))}, 1 session`)
    await calendar(page).getByRole('button', { name: `${formatDay(ago(9))}, 2 sessions` }).click()
    await expect(listed(page)).toHaveCount(2)
    await calendar(page).getByRole('button', { name: `${formatDay(ago(8))}, no sessions` }).click()
    await expect(listed(page)).toHaveCount(0)
  })

  test(`the keyboard reaches a day and opens its session, with motion ${reducedMotion}`, async ({ launch }, testInfo) => {
    const dir = claudeFolder(testInfo.outputPath('claude'), [on('harbour', 9), on('copper', 1)])
    const { page } = await launch({ env: { CLAUDE_CONFIG_DIR: dir } })
    await page.emulateMedia({ reducedMotion })
    await open(page)
    await settled(page)
    const chosen = calendar(page).locator('[aria-pressed="true"]')
    for (let presses = 0; presses < 40 && !await chosen.evaluate((button) => button === document.activeElement); presses++) await page.keyboard.press('Tab')
    await expect(chosen).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('ArrowUp')
    await expect(calendar(page).getByRole('button', { name: formatDay(ago(9)) })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(listed(page)).toHaveText([/harbour/])
    await page.keyboard.press('Tab')
    await expect(listed(page).getByRole('button')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('complementary', { name: 'harbour' })).toBeVisible()
  })
}

test('levels differ by character', async ({ launch }, testInfo) => {
  const dir = claudeFolder(testInfo.outputPath('claude'), [on('a', 1, 2, 3, 4), on('b', 2, 3, 4), on('c', 3, 4), on('d', 4)])
  const { page } = await launch({ env: { CLAUDE_CONFIG_DIR: dir } })
  await open(page)
  await settled(page)
  const marks = await Promise.all([5, 1, 2, 3, 4].map((day) => calendar(page).getByRole('button', { name: `${formatDay(ago(day))},` }).innerText()))
  expect(new Set(marks).size).toBe(5)
})

test('still counts a session that its agent has deleted, until CLEAR', async ({ launch }, testInfo) => {
  const dir = claudeFolder(testInfo.outputPath('claude'), [on('harbour', 1), on('SECRET', 2)])
  const env = { CLAUDE_CONFIG_DIR: dir }
  const first = await launch({ env })
  await open(first.page)
  await expect(first.page.getByRole('status')).toContainText('1 session')
  const folder = (await first.page.evaluate(() => window.operator.history.get())).folder
  await first.app.close()
  // The folder is called SECRET too, and is kept.
  const text = readdirSync(folder).map((file) => readFileSync(path.join(folder, file), 'utf8')).join()
  expect(text).toContain('/home/dev/SECRET')
  expect(text.replaceAll('/home/dev/SECRET', '')).not.toContain('SECRET')

  rmSync(transcriptOf(dir, 1))
  const { page } = await launch({ env })
  await open(page)
  await settled(page)
  const day = calendar(page).getByRole('button', { name: `${formatDay(ago(2))},` })
  await expect(day).toHaveAccessibleName(/1 session$/)
  await day.click()
  await expect(listed(page)).toHaveText([/Claude.*SECRET.*NO LONGER ON DISK/])
  await expect(listed(page).getByRole('button')).toHaveCount(0)

  await open(page, 'SETTINGS')
  await page.locator('#kept-numbers').getByRole('button', { name: 'CLEAR' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'CLEAR' }).click()
  await expect(page.locator('#kept-numbers')).toContainText('All of it is still on disk.')
  await open(page)
  await expect(day).toHaveAccessibleName(/no sessions$/)
})

test('says before CLEAR that it cannot tell about a platform that is off', async ({ launch }, testInfo) => {
  const env = { CLAUDE_CONFIG_DIR: claudeFolder(testInfo.outputPath('claude'), [on('harbour', 1)]) }
  const { page } = await launch({ env })
  await open(page)
  await expect(page.getByRole('status')).toContainText('1 session')
  await page.evaluate(() => window.operator.plugins.setEnabled('claude/cli', false))
  await open(page, 'SETTINGS')
  const kept = page.locator('#kept-numbers')
  await expect(kept).toContainText("1 session can't be checked now")
  await kept.getByRole('button', { name: 'CLEAR' }).click()
  await expect(page.getByRole('dialog')).toContainText("1 session can't be checked now")
})
