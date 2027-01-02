import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { _electron, expect, test as base, type ElectronApplication, type Page } from '@playwright/test'

interface LaunchOptions {
  boot?: boolean
  env?: Record<string, string>
  /** What the person's config.json says. */
  config?: object
  /** A packaged app, in place of the built one. */
  executablePath?: string
}
interface Launched { app: ElectronApplication; page: Page; configFile: string }

/** A wall that comes back at launch can be there before the main window. */
async function mainWindow(app: ElectronApplication): Promise<Page> {
  const find = () => app.windows().find((window) => window.url().includes('index.html') && !window.url().includes('wall='))
  await expect.poll(() => Boolean(find()), { timeout: 15_000 }).toBe(true)
  return find()!
}

/** `launch()` starts the built app and skips the start-up, unless asked to play it. Each test gets its own empty settings folder, kept between launches. */
export const test = base.extend<{ launch: (options?: LaunchOptions) => Promise<Launched> }>({
  // eslint-disable-next-line no-empty-pattern
  launch: async ({}, use) => {
    const userData = await mkdtemp(path.join(tmpdir(), 'operator-e2e-'))
    // Never this computer's own sessions, or its own config file.
    const noSessions = path.join(userData, 'no-sessions')
    const noAgents = { CLAUDE_CONFIG_DIR: noSessions, OPERATOR_CLAUDE_DESKTOP_DIR: noSessions, OPERATOR_CLAUDE_MANAGED_DIR: noSessions, COPILOT_HOME: noSessions, COPILOT_SKILLS_DIRS: '', CODEX_HOME: noSessions, GROK_HOME: noSessions, OPERATOR_OPENCODE_DIR: noSessions, PI_CODING_AGENT_DIR: noSessions, PI_CODING_AGENT_SESSION_DIR: '', OPERATOR_AGENTS_DIR: noSessions, OPERATOR_OLLAMA_DIR: noSessions, OPERATOR_APPLE_FM_DIR: noSessions, OPERATOR_CONFIG_DIR: '' }
    // Nor GitHub or skills.sh: nothing answers here.
    const noReleases = { OPERATOR_RELEASE_URL: 'http://127.0.0.1:9/', OPERATOR_SKILLS_SEARCH_URL: 'http://127.0.0.1:9/' }
    const apps: ElectronApplication[] = []
    await use(async ({ boot = false, env = {}, config, executablePath } = {}) => {
      if (config) {
        await mkdir(path.join(userData, 'config'), { recursive: true })
        await writeFile(path.join(userData, 'config', 'config.json'), JSON.stringify(config))
      }
      const app = await _electron.launch({ executablePath, args: [...(executablePath ? [] : ['.']), `--user-data-dir=${userData}`], env: { ...process.env as Record<string, string>, ...noAgents, ...noReleases, ...env } })
      apps.push(app)
      // The computer's own mouse stays out of it: as windows of other tests come and go, it would enter and leave these.
      await app.evaluate(({ app, BrowserWindow }) => {
        const ignore = (window: Electron.BrowserWindow) => window.setIgnoreMouseEvents(true)
        BrowserWindow.getAllWindows().forEach(ignore)
        app.on('browser-window-created', (_event, window) => ignore(window))
      })
      const page = await mainWindow(app)
      await page.getByRole('navigation').waitFor()
      if (!boot) {
        await page.keyboard.press('Escape')
        await page.locator('[data-rain]').waitFor()
      }
      return { app, page, configFile: path.join(userData, 'config', 'config.json') }
    })
    await Promise.all(apps.map((app) => app.close().catch(() => undefined)))
    await rm(userData, { recursive: true, force: true })
  },
})

export { expect }

/** From full-page rain down to the sessions, as a mouse does it, but without one that rests on the page. */
export async function intoDownpour(page: Page): Promise<void> {
  await page.locator('[data-full="falling"] button').dispatchEvent('click', { detail: 1 })
  await expect(page.locator('[data-layout="downpour"]')).toBeVisible()
}

/** Waits for the window to show first, because macOS then shrinks it to fit the screen, and an earlier size would be lost. */
export async function resize({ app, page }: Pick<Launched, 'app' | 'page'>, width: number, height = 700): Promise<void> {
  await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())).toBe(true)
  await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setContentSize(size.width, size.height), { width, height })
  await page.waitForFunction((expected) => window.innerWidth === expected, width)
}
