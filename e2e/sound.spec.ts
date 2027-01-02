import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import ts from 'typescript'
import { expect, intoDownpour, test } from './app'
import { audio, listen, sounds, startAgain } from './listen'

const demo = { env: { OPERATOR_DEMO: '1' } }
const settled = (page: Page) => page.locator('[data-rain="settled"]').waitFor()
const go = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click()
const button = (page: Page) => page.getByRole('navigation').getByRole('button', { name: 'SOUND', exact: true })

/** The home screen after a start-up that was skipped, and how many sounds there were. */
async function ready(page: Page) {
  await listen(page)
  // Pressed by the page as soon as the start-up sounds, because on a slow computer that is over before a test gets to it.
  await page.addInitScript(() => {
    const press = () => (window.heard.sounds.length ? window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })) : requestAnimationFrame(press))
    requestAnimationFrame(press)
  })
  await startAgain(page)
  await expect.poll(() => sounds(page)).toBeGreaterThan(0)
  await settled(page)
  return sounds(page)
}

test('each sound is heavy, ends in time, and is never too loud', async ({ launch }) => {
  const { page } = await launch()
  // The recipes alone, as the app has them, in a context that renders faster than it plays.
  const code = ts.transpileModule(readFileSync('src/sound/recipes.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext } }).outputText
  const measured = await page.evaluate(async (source) => {
    const made = {} as typeof import('../src/sound/recipes')
    new Function('exports', source)(made)
    const render = async (name: 'boot' | 'load' | 'settle', options?: object, below?: number) => {
      const ctx = new OfflineAudioContext(1, 48_000 * 4, 48_000)
      const limited = made.limiter(ctx)
      const filter = ctx.createBiquadFilter()
      if (below) filter.frequency.value = below
      limited.connect(below ? filter : ctx.destination)
      filter.connect(ctx.destination)
      made.RECIPES[name](ctx, limited, 0, options as never)
      const samples = (await ctx.startRendering()).getChannelData(0)
      const loudest = (from: number, to = 4) => samples.slice(from * 48_000, to * 48_000).reduce((most, value) => Math.max(most, Math.abs(value)), 0)
      const lasts = (made.LASTS[name] as (options: unknown) => number)(options)
      const energy = samples.reduce((sum, value) => sum + value * value, 0)
      return { name, energy, peak: loudest(0), after: loudest(lasts), print: samples.reduce((sum, value, i) => sum + value * (i % 997), 0) }
    }
    /** With the part of its energy that is bass. */
    const weigh = async (...[name, options]: Parameters<typeof render>) => {
      const [whole, bass] = await Promise.all([render(name, options), render(name, options, 150)])
      return { ...whole, bass: bass.energy / whole.energy }
    }
    return Promise.all([
      weigh('boot'), weigh('load', { screen: 1 }), weigh('load', { screen: 1 }), weigh('load', { screen: 2 }), weigh('load', { screen: 6 }),
      weigh('settle', { sessions: 60, durationMs: 1300 }), weigh('settle', { sessions: 1, durationMs: 1300 }),
    ])
  }, code)
  for (const { name, peak, after, bass } of measured) {
    expect(bass, `${name}, the part that is bass`).toBeGreaterThan(0.5)
    expect(peak, name).toBeGreaterThan(0.05)
    expect(peak, name).toBeLessThanOrEqual(0.5)
    expect(after, `${name}, once it is over`).toBeLessThan(0.001)
  }
  const [, sessions, again, tokens] = measured
  // Chromium's filters round a little differently each time.
  expect(again.print).toBeCloseTo(sessions.print, 0)
  expect(tokens.print).not.toBeCloseTo(sessions.print, 0)
})

test('the start-up sounds without a click, then the audio rests', async ({ launch }) => {
  const { page } = await launch()
  await listen(page)
  // Said by the page, because asking it would count as a click.
  const running = page.waitForEvent('console', (message) => message.text().startsWith('audio runs'))
  await startAgain(page)
  expect((await running).text()).toBe('audio runs, clicked: false')
  await settled(page)
  // The first screen falls under the start-up's rumble.
  expect(await sounds(page)).toBe(1)
  await expect.poll(() => audio(page)).toEqual(['suspended'])
})

test('a screen and the glide to Monitors each have a sound, and reading again has none', async ({ launch }) => {
  const { page } = await launch(demo)
  // The start-up, and RAIN once it was skipped.
  expect(await ready(page)).toBe(2)
  await go(page, 'TOKENS')
  await settled(page)
  expect(await sounds(page)).toBe(3)
  await go(page, 'RAIN')
  await settled(page)
  await intoDownpour(page)
  await page.keyboard.press('m')
  await page.locator('[data-layout="monitors"][data-gliding="false"]').waitFor()
  expect(await sounds(page)).toBe(5)
  await page.keyboard.press('m')
  await page.locator('[data-layout="downpour"][data-gliding="false"]').waitFor()
  await page.keyboard.press('h')
  await page.getByRole('button', { name: 'REFRESH' }).click()
  await page.locator('[data-rain="falling"]').waitFor()
  await settled(page)
  expect(await sounds(page)).toBe(5)
})

test('SOUND in the sidebar silences it, also after a restart', async ({ launch }) => {
  const first = await launch()
  const before = await ready(first.page)
  await expect(button(first.page)).toHaveAttribute('aria-pressed', 'true')
  await button(first.page).click()
  await expect(button(first.page)).toHaveAttribute('aria-pressed', 'false')
  await go(first.page, 'TOKENS')
  await settled(first.page)
  expect(await sounds(first.page)).toBe(before)
  await expect.poll(() => first.page.evaluate(() => window.operator.settings.get())).toMatchObject({ sound: false })
  await first.app.close()

  const { page } = await launch()
  await listen(page)
  await startAgain(page)
  await settled(page)
  expect(await audio(page)).toEqual([])
})

test('SETTINGS has the volume, and plays each sound', async ({ launch }) => {
  const { page } = await launch()
  await ready(page)
  await go(page, 'SETTINGS')
  await settled(page)
  const section = page.locator('#sound')
  await section.getByRole('slider', { name: 'Volume' }).fill('20')
  await expect.poll(() => page.evaluate(() => window.operator.settings.get())).toMatchObject({ volume: 20 })
  for (const name of ['START-UP', 'A SCREEN', 'MONITORS']) {
    const before = await sounds(page)
    await section.getByRole('button', { name }).click()
    expect(await sounds(page), name).toBe(before + 1)
  }
  const credits = section.getByRole('listitem').getByRole('link')
  await expect(credits).toHaveText([/HollywoodEdge/, /lokohighman/, /Intro-Boom/, /FxProSound/, /Top-Up-Sounds/])
  for (const link of await credits.all()) expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(24)
  await section.getByRole('checkbox', { name: 'Sound' }).uncheck()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(section.getByRole('button', { name: 'START-UP' })).toBeDisabled()
})

test('nothing sounds without movement, in accessible mode or behind the lock', async ({ launch }) => {
  const { app, page } = await launch(demo)
  const before = await ready(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await go(page, 'TOKENS')
  await settled(page)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.evaluate(() => window.operator.settings.set({ accessible: 'on' }))
  await expect(page.locator('html')).toHaveAttribute('data-accessible', 'on')
  await expect(button(page)).toHaveCount(0)
  // The one fall of accessible mode, which ends in Monitors.
  await go(page, 'RAIN')
  await page.locator('[data-layout="monitors"][data-gliding="false"]').waitFor()
  await page.evaluate(() => window.operator.settings.set({ accessible: 'off' }))
  await expect(button(page)).toBeVisible()
  expect(await sounds(page)).toBe(before)

  // A window that gets the focus counts as unlocked, and other tests' windows pass the focus on as they close.
  await app.evaluate(({ app, powerMonitor }) => {
    app.removeAllListeners('browser-window-focus')
    powerMonitor.emit('lock-screen')
  })
  await page.addInitScript(() => window.addEventListener('focus', (event) => event.stopImmediatePropagation(), { capture: true }))
  await startAgain(page)
  await page.locator('[data-rain]').waitFor()
  expect(await audio(page)).toEqual([])
})

test('a wall is silent', async ({ launch }) => {
  const { app, page } = await launch({ env: { ...demo.env, OPERATOR_EXTRA_SCREEN: '1' } })
  await listen(page.context())
  await page.keyboard.press('h')
  const [wall] = await Promise.all([app.waitForEvent('window'), page.getByRole('button', { name: 'ALL SCREENS' }).click()])
  await intoDownpour(wall)
  await wall.reload()
  await intoDownpour(wall)
  await wall.keyboard.press('m')
  await wall.locator('[data-layout="monitors"][data-gliding="false"]').waitFor()
  expect(await audio(wall)).toEqual([])
})

test('broken audio doesn’t stop the app', async ({ launch }) => {
  const { page } = await launch()
  const errors: string[] = []
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  await page.addInitScript(() => { window.AudioContext = class { constructor() { throw new Error('no audio here') } } as unknown as typeof AudioContext })
  await startAgain(page)
  await settled(page)
  await go(page, 'SETTINGS')
  await expect(page.getByRole('heading', { name: 'SETTINGS', exact: true })).toBeVisible()
  expect(errors.filter((text) => text.includes('There is no sound'))).toHaveLength(1)
})
