import type { Locator, Page } from '@playwright/test'
import { expect, test } from './app'

const demo = { env: { OPERATOR_DEMO: '1' } }
const goTo = (page: Page, label: string) => page.getByRole('navigation', { name: 'Screens' }).getByRole('button', { name: label, exact: true }).click()

/** Higher on the screen, and sooner for the keyboard and a screen reader. */
async function isAbove(first: Locator, second: Locator) {
  await expect(first).toBeVisible({ timeout: 15_000 })
  await expect(second).toBeVisible({ timeout: 15_000 })
  expect((await first.boundingBox())!.y).toBeLessThan((await second.boundingBox())!.y)
  const list = await second.elementHandle()
  expect(await first.evaluate((node, other) => Boolean(node.compareDocumentPosition(other!) & Node.DOCUMENT_POSITION_FOLLOWING), list)).toBe(true)
}

test('what to know and what can be done come before a list, not after it', async ({ launch }) => {
  const { page } = await launch(demo)
  await goTo(page, 'SESSIONS')
  await isAbove(page.getByRole('navigation', { name: 'Pages' }), page.getByRole('list', { name: 'Sessions' }))
  await page.getByRole('button', { name: 'OLDER', exact: true }).click()
  await expect(page.getByRole('button', { name: 'OLDER', exact: true })).toBeFocused()

  await goTo(page, 'TOKENS')
  await isAbove(page.getByText('Only what the agents write down is counted.'), page.locator('#days'))

  await goTo(page, 'SKILLS')
  const places = page.getByRole('navigation', { name: 'Places' })
  await isAbove(places.getByText('Projects come from your sessions.'), places.getByRole('list'))
  await isAbove(places.getByRole('button', { name: 'ADD A FOLDER' }), places.getByRole('list'))

  await goTo(page, 'PLUGINS')
  await page.getByRole('button', { name: /^DETAILS: / }).first().click()
  await isAbove(page.getByText('This is what the plugin declares.'), page.locator('#plugin-access').getByRole('list').first())
})
