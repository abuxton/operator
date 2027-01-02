import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Page } from '@playwright/test'
import { expect, test } from './app'

test.skip(process.platform === 'win32', "Operator doesn't look for programs on Windows yet")

const PHRASE = 'guns, lots of guns'
const field = (page: Page) => page.getByRole('textbox', { name: 'Operator, I need…' })
const drop = (page: Page) => page.locator('[data-kit]')

async function list() {
  const asked: string[] = []
  const server = createServer((request, response) => { asked.push(request.url!); response.end('{"skills":[]}') })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  return { asked, env: { OPERATOR_SKILLS_SEARCH_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}/` }, close: () => { server.closeAllConnections(); server.close() } }
}
async function say(page: Page) {
  await page.getByRole('navigation', { name: 'Screens' }).getByRole('button', { name: 'SKILLS', exact: true }).click()
  await field(page).fill(PHRASE)
  await field(page).press('Enter')
}
/** As it was before: the words, the focus and where the page was. */
async function expectBack(page: Page, top: number) {
  await expect(drop(page)).toHaveCount(0)
  await expect(field(page)).toHaveValue(PHRASE)
  await expect(field(page)).toBeFocused()
  expect(await page.evaluate(() => document.querySelector('[data-scroll]')!.scrollTop)).toBe(top)
}

test('the kit arrives, asks nobody, and leaves everything as it was', async ({ launch }) => {
  const { asked, env, close } = await list()
  const { page } = await launch({ env })
  await say(page)
  await expect(drop(page)).toHaveAttribute('data-kit', 'falling')
  await expect(page.getByText('Kit delivered.')).toBeAttached()
  await expectBackAfter(page, () => page.keyboard.press('Escape'))
  // A letter ends it too, and isn't typed.
  await expectBackAfter(page, () => page.keyboard.press('x'), true)
  await expectBackAfter(page, () => drop(page).click(), true)
  // And it ends by itself.
  await field(page).press('Enter')
  await expect(drop(page)).toBeVisible()
  // Below 10 frames a second it takes longer: a frame never counts for more than 100 ms.
  await expect(drop(page)).toHaveCount(0, { timeout: 45_000 })
  await expectBack(page, 0)
  expect(asked).toEqual([])
  close()
})
async function expectBackAfter(page: Page, end: () => Promise<void>, again = false) {
  if (again) await field(page).press('Enter')
  await expect(drop(page)).toBeVisible()
  await end()
  await expectBack(page, 0)
}

test('with less motion it is a still picture, and without surprises a search', async ({ launch }) => {
  const { asked, env, close } = await list()
  const { page } = await launch({ env })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await say(page)
  await expect(drop(page)).toHaveAttribute('data-kit', 'still')
  await expect(drop(page)).toHaveCount(0, { timeout: 6000 })
  await expectBack(page, 0)
  expect(asked).toEqual([])

  await page.getByRole('button', { name: 'SETTINGS', exact: true }).click()
  await page.getByRole('checkbox', { name: 'Surprises' }).uncheck()
  await say(page)
  await expect(page.getByText(`No skills for “${PHRASE}”`)).toBeVisible()
  await expect(drop(page)).toHaveCount(0)
  expect(asked).toContain('/?q=guns%2C+lots+of+guns')
  close()
})
