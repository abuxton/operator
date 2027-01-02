import { expect, test } from './app'

test('opens one secure window', async ({ launch }) => {
  const { app, page } = await launch()
  expect(app.windows()).toHaveLength(1)
  await expect(page).toHaveTitle('Operator')
  expect(await page.evaluate(() => typeof (window as unknown as { require?: unknown }).require)).toBe('undefined')
  expect(await page.evaluate(() => Object.keys(window.operator))).toEqual(['app', 'window', 'settings', 'config', 'updates', 'walls', 'rabbit', 'sessions', 'notes', 'history', 'skills', 'packages', 'plugins', 'on'])
})

test('applies the content security policy to the built page', async ({ launch }) => {
  const { page } = await launch()
  const blocked = await page.evaluate(() => new Promise<string>((resolve) => {
    document.addEventListener('securitypolicyviolation', (event) => resolve(event.effectiveDirective), { once: true })
    fetch('https://example.com').catch(() => setTimeout(() => resolve('not blocked by policy'), 200))
  }))
  expect(blocked).toBe('connect-src')
})

test('refuses bad arguments and links that are not https', async ({ launch }) => {
  const { page } = await launch()
  const attempt = (url: unknown) =>
    page.evaluate((value) => window.operator.app.openExternal(value as string).then(() => 'opened', (e: Error) => e.message), url)
  expect(await attempt('file:///etc/passwd')).toContain('Only https links')
  expect(await attempt(42)).toContain('Invalid arguments')
})
