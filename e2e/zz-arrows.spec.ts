import { expect, resize, test } from './app'

const demo = { env: { OPERATOR_DEMO: '1' } }
test('scrolls after a click', async ({ launch }) => {
  const launched = await launch(demo)
  const { page } = launched
  await resize(launched, 1300)
  await page.getByRole('navigation', { name: 'Screens' }).getByRole('button', { name: 'SETTINGS' }).click()
  await page.locator('[data-rain="settled"]').waitFor()
  await page.evaluate(() => {
    const log: string[] = (window as never as { log: string[] }).log = []
    const name = (e: unknown) => e instanceof Element ? `${e.tagName}#${e.id}.${e.textContent?.slice(0, 12)}` : String(e === document ? 'document' : e === window ? 'window' : e)
    const say = (e: Event) => log.push(`${Math.round(performance.now())} ${e.type}${e instanceof KeyboardEvent ? ` ${e.key}` : ''} ${name(e.target)} prevented=${e.defaultPrevented} top=${document.querySelector('main [data-scroll]')?.scrollTop} active=${name(document.activeElement)} has=${document.hasFocus()} ${document.visibilityState}`)
    for (const type of ['pointerdown', 'click', 'keydown', 'keyup', 'scroll', 'scrollend', 'focusin', 'blur', 'focus', 'resize']) window.addEventListener(type, (e) => { setTimeout(() => say(e)) }, true)
  })
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('main button:focus')).toHaveCount(1)
  await page.getByRole('heading', { level: 1 }).click()
  const scrolled = () => page.locator('main [data-scroll]').evaluate((element) => element.scrollTop)
  const before = await scrolled()
  await page.keyboard.press('ArrowDown')
  const ok = await expect.poll(scrolled, { timeout: 6000 }).toBeGreaterThan(before).then(() => true, () => false)
  if (!ok) {
    const say = async (what: string) => console.log(`STUCK ${what} ${await page.evaluate(() => { const s = document.querySelector('main [data-scroll]')!; const r = JSON.stringify([s.scrollTop, s.scrollHeight, s.clientHeight, (window as never as { log: string[] }).log]); (window as never as { log: string[] }).log.length = 0; return r })}`)
    await say('first')
    await page.keyboard.press('ArrowDown')
    await page.waitForTimeout(1500)
    await say('second press')
  }
  expect(ok).toBe(true)
})
