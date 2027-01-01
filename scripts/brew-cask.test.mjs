import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { CASK, writeCask } from './brew-cask.mjs'

let folder
let file
beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), 'operator-cask-'))
  file = path.join(folder, 'operator.rb')
})
afterEach(() => rmSync(folder, { recursive: true, force: true }))

const DMG = Buffer.from('an invented disk image')
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

/** GitHub with one release, `sent` being what arrives of its file. */
function github(version, release = {}, sent = DMG) {
  const asset = { name: `Operator-Mac-${version}-arm64.dmg`, size: DMG.length, digest: `sha256:${sha256(DMG)}` }
  return async (url) => {
    if (url === `https://api.github.com/repos/abuxton/operator/releases/tags/v${version}`) return Response.json({ draft: false, prerelease: false, assets: [asset], ...release })
    if (url === `https://github.com/abuxton/operator/releases/download/v${version}/${asset.name}`) return new Response(sent)
    return new Response('', { status: 404 })
  }
}

test('writes the version and the checksum of the file, and the same again', async () => {
  await writeCask('0.2.0', { file, get: github('0.2.0') })
  const first = readFileSync(file, 'utf8')
  expect(first).toContain('version "0.2.0"')
  expect(first).toContain(`sha256 "${sha256(DMG)}"`)
  await writeCask('0.2.0', { file, get: github('0.2.0') })
  expect(readFileSync(file, 'utf8')).toBe(first)
})

test('goes on to a newer version', async () => {
  await writeCask('0.9.0', { file, get: github('0.9.0') })
  await writeCask('0.10.0', { file, get: github('0.10.0') })
  expect(readFileSync(file, 'utf8')).toContain('version "0.10.0"')
})

test.each([
  ['a draft', '0.2.0', github('0.2.0', { draft: true }), 'is a draft'],
  ['a pre-release', '0.2.0', github('0.2.0', { prerelease: true }), 'is a pre-release'],
  ['a candidate', '0.2.0-rc.1', github('0.2.0-rc.1'), "isn't a released version"],
  ['a version that is not published', '0.3.0', github('0.2.0'), 'no published release'],
  ['a release without the file', '0.2.0', github('0.2.0', { assets: [] }), 'has no Operator-Mac-0.2.0-arm64.dmg'],
  ['a download that stops half-way', '0.2.0', github('0.2.0', {}, DMG.subarray(0, 9)), "didn't arrive whole"],
  ['another file of the same length', '0.2.0', github('0.2.0', {}, Buffer.alloc(DMG.length)), "didn't arrive whole"],
])('%s changes nothing', async (_, version, get, why) => {
  await expect(writeCask(version, { file, get })).rejects.toThrow(why)
  expect(existsSync(file)).toBe(false)
})

test('an older version changes nothing', async () => {
  writeFileSync(file, '  version "0.10.0"\n')
  await expect(writeCask('0.9.0', { file, get: github('0.9.0') })).rejects.toThrow('already has 0.10.0')
  expect(readFileSync(file, 'utf8')).toBe('  version "0.10.0"\n')
})

test('the cask runs nothing on the computer, leaves the mark of macOS alone, and downloads only from our releases', () => {
  const cask = readFileSync(CASK, 'utf8')
  expect(cask).not.toMatch(/flight|xattr|quarantine|installer|script:|system_command/)
  const addresses = [...cask.matchAll(/https?:\/\/[^"\s]+/g)].map(([address]) => address)
  expect(addresses).toEqual(['https://github.com/abuxton/operator/releases/download/v#{version}/Operator-Mac-#{version}-arm64.dmg', 'https://github.com/abuxton/operator'])
})
