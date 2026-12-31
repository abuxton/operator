import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, resize, test } from './app'

/** Stands in for GitHub. */
let github: Server
let url: string
let asked: number
let latest: string | null

test.beforeEach(async () => {
  [asked, latest] = [0, null]
  github = createServer((_request, response) => {
    asked++
    response.writeHead(latest ? 200 : 404, { 'content-type': 'application/json' })
    response.end(JSON.stringify(latest ? { tag_name: `v${latest}`, html_url: `https://github.com/abuxton/operator/releases/tag/v${latest}` } : {}))
  })
  await new Promise<void>((done) => { github.listen(0, '127.0.0.1', done) })
  url = `http://127.0.0.1:${(github.address() as AddressInfo).port}/`
})
test.afterEach(() => { github.close() })

test('the version is in the sidebar at every width, and leads to About', async ({ launch }) => {
  const launched = await launch()
  const { page } = launched
  const version = await page.evaluate(() => window.operator.app.version())
  const tag = page.getByRole('navigation').getByRole('button', { name: `Version ${version}` })
  for (const width of [1200, 700, 480]) {
    await resize(launched, width)
    await expect(tag).toBeInViewport({ ratio: 1 })
    await expect(tag).toContainText(`v${version}`)
  }
  await tag.click()
  await expect(page.locator('#about')).toBeFocused()
  await expect(page.getByText("GitHub couldn't be reached")).toBeVisible()
  // Again, from the same screen.
  await page.getByRole('heading', { name: 'SETTINGS' }).click()
  await tag.click()
  await expect(page.locator('#about')).toBeFocused()
})

test('says there is a newer version, and how to get it', async ({ launch }) => {
  latest = '99.0.0'
  const { app, page } = await launch({ env: { OPERATOR_RELEASE_URL: url } })
  const tag = page.getByRole('navigation').getByRole('button', { name: 'Version 99.0.0 is out' })
  await expect(tag).toContainText('99.0.0 OUT')
  await tag.click()
  await expect(page.getByText('99.0.0 is out.')).toBeVisible()
  // The tests weren't started with `npm run dev`, so the real clone is left alone.
  await page.getByRole('button', { name: 'UPDATE', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('started with npm run dev or npm start')

  await app.evaluate(({ shell }) => {
    shell.openExternal = async (link) => { (globalThis as { opened?: string }).opened = link }
  })
  await page.getByRole('button', { name: "WHAT'S NEW" }).click()
  await expect.poll(() => app.evaluate(() => (globalThis as { opened?: string }).opened)).toBe('https://github.com/abuxton/operator/releases/tag/v99.0.0')
})

test('CHECK NOW finds a release that came out since', async ({ launch }) => {
  const { page } = await launch({ env: { OPERATOR_RELEASE_URL: url } })
  await page.getByRole('navigation').getByRole('button', { name: 'SETTINGS' }).click()
  await expect(page.getByText('There is no newer version.')).toBeVisible()
  latest = '99.0.0'
  await page.getByRole('button', { name: 'CHECK NOW' }).click()
  await expect(page.getByRole('navigation')).toContainText('99.0.0 OUT')
})

test('switched off, it asks nothing until told to', async ({ launch }) => {
  latest = '99.0.0'
  const first = await launch({ env: { OPERATOR_RELEASE_URL: url } })
  const nav = first.page.getByRole('navigation')
  await expect(nav).toContainText('99.0.0 OUT')
  await nav.getByRole('button', { name: 'SETTINGS' }).click()
  await first.page.getByLabel('Check for a new version every day').uncheck()
  await expect(nav).not.toContainText('99.0.0')
  await expect.poll(() => first.page.evaluate(() => window.operator.settings.get())).toMatchObject({ checkForUpdates: false })
  await first.app.close()

  const before = asked
  const { page } = await launch({ env: { OPERATOR_RELEASE_URL: url } })
  await page.getByRole('navigation').getByRole('button', { name: 'SETTINGS' }).click()
  await expect(page.getByText('Not checked yet.')).toBeVisible()
  expect(asked).toBe(before)
  await page.getByRole('button', { name: 'CHECK NOW' }).click()
  await expect(page.getByText('99.0.0 is out.')).toBeVisible()
})
