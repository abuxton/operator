import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from './app'
import { offeredHere } from './systems'

test.skip(!offeredHere('ollama/cli'), "The plugin's manifest doesn't offer this on this system")

test('remembers a terminal chat that has closed, and says nothing is missing from it', async ({ launch }, testInfo) => {
  const env = { OPERATOR_OLLAMA_DIR: testInfo.outputPath('models') }
  mkdirSync(env.OPERATOR_OLLAMA_DIR, { recursive: true })
  const first = await launch({ env })
  await first.app.close()
  const own = path.join(path.dirname(path.dirname(first.configFile)), 'plugin-data', 'ollama')
  mkdirSync(own, { recursive: true })
  const time = new Date(Date.now() - 60_000).toISOString()
  // No process has this number.
  writeFileSync(path.join(own, 'chats.json'), JSON.stringify([{ pid: 99_999_999, startedAt: time, lastSeenAt: time, ended: false, title: 'llama3.2:3b', model: 'llama3.2:3b' }]))

  const { page } = await launch({ env })
  await page.getByRole('navigation').getByRole('button', { name: 'SESSIONS' }).click()
  await page.getByText('llama3.2:3b').first().click()
  const panel = page.getByRole('complementary').filter({ hasText: 'Your tags' })
  await expect(panel).toContainText('ENDED')
  await expect(panel).toContainText('did not record how much context')
  await expect(panel).not.toContainText('Reading the session')
  await expect(panel).not.toContainText('no longer on disk')
})
