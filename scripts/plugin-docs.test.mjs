import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'

let folder
beforeEach(() => {
  folder = path.join(mkdtempSync(path.join(tmpdir(), 'plugin-docs-')), 'plugins')
  // The real ones, without their code.
  for (const id of ['demo', 'claude']) {
    for (const file of ['operator.plugin.json', 'README.md']) cpSync(`plugins/${id}/${file}`, path.join(folder, id, file))
  }
})
afterEach(() => rmSync(path.dirname(folder), { recursive: true }))

const check = () => {
  const { status, stderr } = spawnSync('node', ['scripts/plugin-docs.mjs', '--check', folder], { encoding: 'utf8' })
  return status === 0 ? 'fine' : stderr
}
const write = () => execFileSync('node', ['scripts/plugin-docs.mjs', folder])
const change = (edit) => {
  const file = path.join(folder, 'demo', 'operator.plugin.json')
  const manifest = JSON.parse(readFileSync(file, 'utf8'))
  edit(manifest)
  writeFileSync(file, JSON.stringify(manifest))
}

test('accepts the plugins as they are, and names one that lacks a file, the demo too', () => {
  expect(check()).toBe('fine')
  rmSync(path.join(folder, 'demo', 'README.md'))
  rmSync(path.join(folder, 'claude', 'operator.plugin.json'))
  expect(check()).toMatch(/demo: README\.md is missing/)
  expect(check()).toMatch(/claude: operator\.plugin\.json is missing/)
}, 30_000)

test('accepts a copy of the template under another name, as the guide has it', () => {
  const copy = path.join(folder, 'zebra')
  cpSync('examples/plugin-template', copy, { recursive: true })
  for (const file of ['operator.plugin.json', 'README.md']) {
    const text = readFileSync(path.join(copy, file), 'utf8')
    writeFileSync(path.join(copy, file), text.replaceAll('plugin-template', 'zebra').replaceAll('PLUGIN_TEMPLATE_HOME', 'ZEBRA_HOME').replaceAll('Template agent', 'Zebra'))
  }
  write()
  expect(check()).toBe('fine')
  expect(readFileSync(path.join(copy, 'README.md'), 'utf8')).not.toMatch(/template/i)
}, 30_000)

test('names a platform that does not say what it needs', () => {
  change((manifest) => { delete manifest.contributes[1].requires })
  expect(check()).toMatch(/demo: demo\/cli has no "requires"/)
}, 30_000)

test('names a field it does not know, and a plugin that is not called after its folder', () => {
  change((manifest) => { manifest.contributes[1].limit = ['Nothing.'] })
  expect(check()).toMatch(/demo: .*contributes\.1\.limit/)
  change((manifest) => { delete manifest.contributes[1].limit; manifest.id = 'other' })
  expect(check()).toMatch(/demo: .*"other"/)
}, 30_000)

test('fails after a change to the JSON until it is run, and a second run changes nothing', () => {
  change((manifest) => { manifest.contributes[1].settings[0].help = 'Something new.' })
  expect(check()).toMatch(/demo: README\.md is out of date\. Run: npm run docs:plugins/)
  write()
  expect(check()).toBe('fine')
  const now = () => readdirSync(folder).map((id) => readFileSync(path.join(folder, id, 'README.md'), 'utf8'))
  const before = now()
  expect(before.join()).toContain('Something new.')
  write()
  expect(now()).toEqual(before)
}, 30_000)
