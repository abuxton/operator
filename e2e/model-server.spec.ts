import { mkdirSync } from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, test } from './app'
import { offeredHere } from './systems'

test.skip(!offeredHere('ollama/server'), "The plugin's manifest doesn't offer this on this system")

test('shows what a model server does, once its port is set in PLUGINS', async ({ launch }, testInfo) => {
  let prompt = 1000
  const server = http.createServer(({ url }, response) => response.end(url === '/metrics'
    ? `ollama_requests_running 1\nollama_requests_total{status="200"} ${prompt / 100}\nollama_prompt_tokens_total ${prompt}\nollama_completion_tokens_total 10\n`
    : '{"models":[{"name":"llama3.2:3b","expires_at":"2027-01-01T12:00:00Z"}]}'))
  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve) })
  try {
    const { port } = server.address() as AddressInfo
    const dir = testInfo.outputPath('models')
    mkdirSync(dir, { recursive: true })
    const { page } = await launch({ env: { OPERATOR_OLLAMA_DIR: dir } })
    const open = (name: string) => page.getByRole('navigation').getByRole('button', { name }).click()
    await open('PLUGINS')
    const platform = page.getByRole('group', { name: 'Ollama server' })
    await page.getByRole('button', { name: 'DETAILS: Ollama' }).click()
    const settings = page.getByRole('region', { name: 'SETTINGS' })
    await expect(settings.getByLabel('Port')).toHaveValue('11434')
    await settings.getByLabel('Port').fill('none')
    await settings.getByRole('button', { name: 'SAVE' }).click()
    await expect(platform.first()).toContainText('a whole number from 1 to 65535. Ollama uses 11434')
    await page.getByRole('button', { name: 'BACK' }).click()
    await platform.getByRole('button', { name: 'SETTINGS: Ollama server' }).click()
    await expect(settings).toBeFocused()
    await settings.getByLabel('Port').fill(String(port))
    await settings.getByRole('button', { name: 'SAVE' }).click()
    await page.getByRole('button', { name: 'BACK' }).click()
    await expect(platform).toContainText('READY')
    await expect.poll(() => page.evaluate(() => window.operator.sessions.list().then((list) => list.length))).toBe(1)
    prompt = 3000
    await page.evaluate(() => window.operator.sessions.refresh())
    await open('SESSIONS')
    await page.getByText('Ollama server').first().click()
    await expect(page.getByRole('row', { name: /Every Ollama model/ })).toContainText('2')
    await expect(page.getByText('no longer on disk')).toHaveCount(0)

    await new Promise((resolve) => { server.close(resolve); server.closeAllConnections() })
    await page.evaluate(() => window.operator.sessions.refresh())
    await open('PLUGINS')
    await expect(platform).toContainText('OFFLINE')
    await expect(platform).toContainText(`Ollama's server isn't running, or doesn't use port ${port}. What it did earlier is still here.`)
    await expect(platform).toContainText('1 session')
    await expect(platform).not.toContainText('READY')
    await platform.getByRole('button', { name: 'WHAT TO DO: Ollama server' }).click()
    await expect(page.getByRole('region', { name: 'CHANGES TO YOUR COMPUTER' })).toContainText('brew services start ollama')
    await expect(page.getByRole('region', { name: 'REQUIREMENTS' })).toContainText('OFFLINE')
  } finally {
    server.close()
    server.closeAllConnections()
  }
})
