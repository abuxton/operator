import { expect, resize, test } from './app'

const demo = { env: { OPERATOR_DEMO: '1' } }
test('counts presses that do not scroll', async ({ launch }) => {
  test.setTimeout(400_000)
  const launched = await launch(demo)
  const { page } = launched
  await resize(launched, 1300)
  await page.getByRole('navigation', { name: 'Screens' }).getByRole('button', { name: 'SETTINGS' }).click()
  await page.locator('[data-rain="settled"]').waitFor()
  const scrolled = () => page.locator('main [data-scroll]').evaluate((element) => element.scrollTop)
  const heading = page.getByRole('heading', { level: 1 })
  const lost: Record<string, string> = {}
  const count: Record<string, number> = {}
  const kinds = [['click, 0 ms', true, 0], ['click, 80 ms', true, 80], ['no click, 0 ms', false, 0], ['no click, 80 ms', false, 80]] as const
  for (let round = 0; round < 40; round++) for (const [name, click, delay] of kinds) {
    await page.locator('main [data-scroll]').evaluate((element) => { element.scrollTop = 0 })
    await page.waitForTimeout(30)
    await heading.click()
    if (!click) await page.waitForTimeout(400)
    await page.keyboard.press('ArrowDown', { delay })
    const ok = await expect.poll(scrolled, { timeout: 1200, intervals: [50] }).toBeGreaterThan(0).then(() => true, () => false)
    count[name] = (count[name] ?? 0) + (ok ? 0 : 1)
    if (!ok) lost[name] = `${lost[name] ?? ''} ${round}`
    await page.waitForTimeout(250)
  }
  console.log(`COUNT of 40 ${JSON.stringify([count, lost])}`)
})
