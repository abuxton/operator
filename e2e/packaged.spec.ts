import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from './app'
import { listen, startAgain } from './listen'

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
const release = path.resolve('release', version)
const arm = process.arch === 'arm64'
const { mac, resources, executablePath } = (() => {
  if (process.platform === 'darwin') {
    const mac = path.join(release, arm ? 'mac-arm64' : 'mac', 'Operator.app')
    return { mac, resources: path.join(mac, 'Contents/Resources'), executablePath: path.join(mac, 'Contents/MacOS/Operator') }
  }
  const windows = process.platform === 'win32'
  const folder = path.join(release, `${windows ? 'win' : 'linux'}-${arm ? 'arm64-' : ''}unpacked`)
  return { mac: '', resources: path.join(folder, 'resources'), executablePath: path.join(folder, windows ? 'Operator.exe' : 'operator') }
})()
// Otherwise a packaged app asks the real GitHub.
const config = { checkForUpdates: false }

test('starts, and lists sessions from the agents\' own files', async ({ launch }, testInfo) => {
  const claude = testInfo.outputPath('claude')
  const project = path.join(claude, 'projects', '-home-dev-project')
  mkdirSync(project, { recursive: true })
  cpSync('plugins/claude/__fixtures__/basic.jsonl', path.join(project, '00000000-0000-4000-8000-000000000001.jsonl'))
  const copilot = testInfo.outputPath('copilot')
  cpSync('plugins/copilot/__fixtures__', copilot, { recursive: true })

  const { app, page } = await launch({ executablePath, config, env: { CLAUDE_CONFIG_DIR: claude, COPILOT_HOME: copilot } })
  expect(await app.evaluate(({ app }) => app.isPackaged)).toBe(true)
  const agents = () => page.evaluate(() => window.operator.sessions.list().then((list) => [...new Set(list.map(({ agent }) => agent))].sort()))
  await expect.poll(agents, { timeout: 20_000 }).toEqual(['claude', 'copilot'])
  await page.getByRole('navigation').getByRole('button', { name: 'SESSIONS' }).click()
  await expect(page.getByRole('list', { name: 'Sessions' }).getByRole('listitem').filter({ hasText: 'Renamed' })).toBeVisible()
})

test('shows its commit, unless it is a release', async ({ launch }) => {
  const git = (...args: string[]) => execFileSync('git', args).toString().trim()
  const isRelease = git('tag', '--points-at', 'HEAD').split(/\s+/).includes(`v${version}`)
  const commit = process.env.OPERATOR_COMMIT?.slice(0, 7) || git('rev-parse', '--short', 'HEAD')
  const { page } = await launch({ executablePath, config })
  const tag = page.getByRole('navigation').getByRole('button', { name: /^Version / })
  await expect(tag).toContainText(`v${version}`)
  if (isRelease) await expect(tag).toHaveText(`v${version}`)
  else await expect(tag).toContainText(commit)
})

test('has every plugin with its document, but the demo', async ({ launch }) => {
  const { app, page } = await launch({ executablePath, config, env: { OPERATOR_DEMO: '1' } })
  const files = await app.evaluate(({ app }) => process.getBuiltinModule('node:fs')
    .readdirSync(`${app.getAppPath()}/dist-electron/plugins`, { recursive: true }).map((file) => String(file).replaceAll('\\', '/')))
  const ids = readdirSync('plugins', { withFileTypes: true }).filter((entry) => entry.isDirectory() && entry.name !== 'demo').map(({ name }) => name)
  expect(files).toEqual(expect.arrayContaining(['support.json', ...ids.flatMap((id) => [`${id}/operator.plugin.json`, `${id}/README.md`])]))
  expect(files).not.toContain('demo')
  for (const id of ids) expect(await page.evaluate((given) => window.operator.plugins.document(given), id), id).toContain('## What you see')
  expect((await page.evaluate(() => window.operator.plugins.list())).refused).toEqual([])
})

test('the start-up sounds without a click', async ({ launch }) => {
  const { page } = await launch({ executablePath, config })
  await listen(page)
  const running = page.waitForEvent('console', (message) => message.text().startsWith('audio runs'))
  await startAgain(page)
  expect((await running).text()).toBe('audio runs, clicked: false')
})

test('has the licences, and About opens them', async ({ launch }) => {
  expect(readFileSync(path.join(resources, 'LICENSE.txt'), 'utf8')).toContain('MIT License')
  const notices = readFileSync(path.join(resources, 'THIRD_PARTY_NOTICES.txt'), 'utf8')
  for (const part of ['Faesel Saeed', 'SIL OPEN FONT LICENSE', '### @fontsource/dotgothic16', '### react-dom', '### electron']) expect(notices).toContain(part)
  // electron-builder puts Chromium's inside the Mac app, and beside the program elsewhere.
  expect(existsSync(path.join(mac ? resources : path.dirname(executablePath), 'LICENSES.chromium.html'))).toBe(true)

  const { app, page } = await launch({ executablePath, config })
  await app.evaluate(({ shell }) => {
    shell.openPath = async (file) => { (globalThis as { opened?: string }).opened = file; return '' }
  })
  await page.getByRole('navigation').getByRole('button', { name: /^Version / }).click()
  await page.getByRole('button', { name: 'LICENCES' }).click()
  await expect.poll(() => app.evaluate(() => (globalThis as { opened?: string }).opened)).toBe(path.join(resources, 'THIRD_PARTY_NOTICES.txt'))
})

test('is signed as a whole', () => {
  test.skip(!mac, 'Only macOS has these signatures')
  execFileSync('codesign', ['--verify', '--deep', '--strict', mac], { stdio: 'inherit' })
  const shown = execFileSync('codesign', ['--display', '--entitlements', '-', '--xml', mac], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  expect(shown).toContain('com.apple.security.cs.disable-library-validation')
})
