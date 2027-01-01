import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { MAX_DOCUMENT } from '../../core/plugin-doc'
import { pluginDocument } from './document'

let root: string
let dir: string
beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'operator-document-'))
  dir = path.join(root, 'acme')
  await mkdir(dir)
})
afterEach(() => rm(root, { recursive: true, force: true }))

it('gives the text of README.md', async () => {
  await writeFile(path.join(dir, 'README.md'), '# Acme\n')
  expect(await pluginDocument(dir)).toBe('# Acme\n')
})

it('gives null when there is none, or a folder in its place', async () => {
  expect(await pluginDocument(dir)).toBeNull()
  await mkdir(path.join(dir, 'README.md'))
  expect(await pluginDocument(dir)).toBeNull()
})

it('reads up to 100 KB and no more', async () => {
  await writeFile(path.join(dir, 'README.md'), 'a'.repeat(MAX_DOCUMENT))
  expect(await pluginDocument(dir)).toHaveLength(MAX_DOCUMENT)
  await writeFile(path.join(dir, 'README.md'), 'a'.repeat(MAX_DOCUMENT + 1))
  expect(await pluginDocument(dir)).toBeNull()
})

it.skipIf(process.platform === 'win32')('does not follow a link to another file', async () => {
  await writeFile(path.join(root, 'secret'), 'secret')
  await symlink(path.join(root, 'secret'), path.join(dir, 'README.md'))
  expect(await pluginDocument(dir)).toBeNull()
})
