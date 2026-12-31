import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { _electron, test as base, type ElectronApplication, type Page } from '@playwright/test'

interface Launched { app: ElectronApplication; page: Page }

/** `launch()` starts the built app and skips the start-up, unless asked to play it. Each test gets its own empty settings folder, kept between launches. */
export const test = base.extend<{ launch: (options?: { boot?: boolean; env?: Record<string, string> }) => Promise<Launched> }>({
  // eslint-disable-next-line no-empty-pattern
  launch: async ({}, use) => {
    const userData = await mkdtemp(path.join(tmpdir(), 'operator-e2e-'))
    // Never this computer's own sessions.
    const noAgents = { CLAUDE_CONFIG_DIR: path.join(userData, 'no-sessions') }
    const apps: ElectronApplication[] = []
    await use(async ({ boot = false, env = {} } = {}) => {
      const app = await _electron.launch({ args: ['.', `--user-data-dir=${userData}`], env: { ...process.env as Record<string, string>, ...noAgents, ...env } })
      apps.push(app)
      const page = await app.firstWindow()
      await page.getByRole('navigation').waitFor()
      if (!boot) {
        await page.keyboard.press('Escape')
        await page.locator('[data-rain]').waitFor()
      }
      return { app, page }
    })
    await Promise.all(apps.map((app) => app.close().catch(() => undefined)))
    await rm(userData, { recursive: true, force: true })
  },
})

export { expect } from '@playwright/test'

export const resize = ({ app, page }: Launched, width: number, height = 700) =>
  app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setContentSize(size.width, size.height), { width, height })
    .then(() => page.waitForFunction((expected) => window.innerWidth === expected, width))
