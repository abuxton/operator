import { chmod, mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from './app'

test.skip(process.platform === 'win32', "Operator doesn't look for programs on Windows yet")

test('says which npx it uses, and helps when there is none', async ({ launch }, info) => {
  const bin = info.outputPath('bin')
  const npx = path.join(bin, 'npx')
  const { page } = await launch({ config: { npxPath: npx } })
  await page.getByRole('navigation', { name: 'Screens' }).getByRole('button', { name: 'SETTINGS' }).click()
  const programs = page.locator('#programs')
  await expect(programs.getByText('There is no npx that works at this path.')).toBeVisible()
  await expect(programs.getByText('brew install node', { exact: true })).toBeVisible()
  await expect(programs.getByText('brew uninstall node')).toBeVisible()

  await mkdir(bin)
  for (const [name, says] of [['node', 'v20.1.0'], ['npx', '10']]) await writeFile(path.join(bin, name), `#!/bin/sh\necho ${says}\n`)
  await Promise.all(['node', 'npx'].map((name) => chmod(path.join(bin, name), 0o755)))
  await programs.getByRole('button', { name: 'CHECK AGAIN' }).click()
  await expect(programs.getByText('The Node.js here is version 20.1.0.')).toBeVisible()
  await writeFile(path.join(bin, 'node'), '#!/bin/sh\necho v24.1.0\n')
  await programs.getByRole('button', { name: 'CHECK AGAIN' }).click()
  await expect(programs.getByRole('status')).toHaveText(`Found ${npx}, with Node.js 24.1.0.`)
  await expect(programs.getByText('brew install node', { exact: true })).toHaveCount(0)

  const field = programs.getByLabel('Path of npx')
  await field.fill('bin/npx')
  await expect(programs.getByRole('button', { name: 'SAVE' })).toBeDisabled()
  await field.fill('')
  await programs.getByRole('button', { name: 'SAVE' }).click()
  await expect.poll(() => page.evaluate(() => window.operator.settings.get())).toMatchObject({ npxPath: '' })
})
