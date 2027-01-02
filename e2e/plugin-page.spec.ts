import type { Page } from '@playwright/test'
import { FONT_SIZE } from '../core/config'
import { expect, resize, test } from './app'

const demo = { env: { OPERATOR_DEMO: '1' } }
const openPlugins = (page: Page) => page.getByRole('navigation').getByRole('button', { name: 'PLUGINS' }).click()
const section = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const top = (page: Page) => page.evaluate(() => document.querySelector('[data-scroll]')!.scrollTop)
const copied = (page: Page) => page.evaluate(() => (globalThis as { copied?: string }).copied)

test('a page opens from the list, and the list comes back where it was, by keyboard alone', async ({ launch }) => {
  const launched = await launch(demo)
  const { page } = launched
  await resize(launched, 900, 500)
  await openPlugins(page)
  await page.getByLabel('Find an agent').fill('gemini')
  const name = page.getByRole('heading', { name: 'Demo agent' }).getByRole('button')
  await name.focus()
  const before = await top(page)
  expect(before).toBeGreaterThan(0)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Demo agent' })).toBeFocused()
  expect(await top(page)).toBe(0)
  await expect(page.getByRole('article')).toContainText('Fills Operator with 24 invented sessions')

  const field = page.getByLabel('Title prefix')
  await field.focus()
  await page.keyboard.type('OOPS')
  await page.keyboard.press('Escape')
  await expect(field).toHaveValue('')
  await page.keyboard.type('DEMO')
  await page.keyboard.press('Enter')
  await expect.poll(() => page.evaluate(() => window.operator.sessions.list().then((list) => list.some(({ displayTitle }) => displayTitle.startsWith('DEMO '))))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(name).toBeFocused()
  expect(await top(page)).toBe(before)
  await expect(page.getByLabel('Find an agent')).toHaveValue('gemini')
})

test('the document shows without its facts, and COPY copies exactly what is beside it', async ({ launch }) => {
  const { page } = await launch(demo)
  await openPlugins(page)
  await page.getByRole('button', { name: 'DETAILS: Demo agent' }).click()
  const about = section(page, 'ABOUT')
  for (const heading of ['What you see', 'How it works', 'Your data', 'If something is wrong']) await expect(about.getByRole('heading', { name: heading })).toBeVisible()
  await expect(about).not.toContainText('What to install')
  // Its first paragraph is at the top of the page already.
  await expect(about).not.toContainText('Fills Operator with')

  await page.evaluate(() => { navigator.clipboard.writeText = async (text) => { (globalThis as { copied?: string }).copied = text } })
  const need = section(page, 'CHANGES TO YOUR COMPUTER').getByRole('group', { name: 'OPERATOR_DEMO=1' })
  for (const [at, text] of ['OPERATOR_DEMO=1 npm run dev', 'unset OPERATOR_DEMO'].entries()) {
    await expect(need.locator('pre').nth(at)).toHaveText(text)
    await need.getByRole('button', { name: 'COPY' }).nth(at).click()
    await expect.poll(() => copied(page)).toBe(text)
  }
})

test('one that is not installed says what it needs, and a link opens in the browser', async ({ launch }) => {
  const { app, page } = await launch()
  await openPlugins(page)
  await page.getByRole('button', { name: 'WHAT IT NEEDS: Claude Code' }).click()
  const requirements = section(page, 'REQUIREMENTS')
  await expect(requirements).toBeFocused()
  const client = requirements.getByRole('group', { name: 'Claude Code', exact: true }).first()
  await expect(client).toContainText('NOT AVAILABLE')
  await client.getByRole('button', { name: 'CHECK AGAIN' }).click()
  await expect(client).toContainText(/Checked at .*Not found\./)

  await app.evaluate(({ shell }) => { shell.openExternal = async (link) => { (globalThis as { opened?: string }).opened = link } })
  const link = requirements.getByRole('link').first()
  const href = (await link.getAttribute('href'))!
  await link.focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => app.evaluate(() => (globalThis as { opened?: string }).opened)).toBe(href)
  await expect(link.getByText(href)).toBeVisible()
  await page.keyboard.press('Shift+Tab')
  await expect(link.getByText(href)).toBeHidden()
})

test('every plugin has a page that fits the smallest window at the largest text size', async ({ launch }) => {
  const launched = await launch({ ...demo, config: { fontSize: FONT_SIZE.max } })
  const { page } = launched
  await resize(launched, 480, 400)
  await openPlugins(page)
  const details = page.getByRole('button', { name: /^DETAILS: / })
  await expect(details.first()).toBeVisible()
  const count = await details.count()
  expect(count).toBeGreaterThanOrEqual(4)
  for (let at = 0; at < count; at++) {
    await details.nth(at).click()
    await expect(page.getByRole('heading', { name: 'Your data' })).toBeVisible()
    const cut = await page.evaluate(() => {
      const scroll = document.querySelector('[data-scroll]')!
      const edge = scroll.getBoundingClientRect().left + scroll.clientWidth
      return [...scroll.querySelectorAll('article *')].filter((each) => getComputedStyle(each).visibility !== 'hidden' && each.getBoundingClientRect().right > edge + 1).map((each) => each.outerHTML.slice(0, 120))
    })
    expect(cut).toEqual([])
    await page.keyboard.press('Escape')
  }
})
