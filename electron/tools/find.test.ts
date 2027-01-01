import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { findProgram } from './find'

let home = ''
beforeEach(async () => { home = await mkdtemp(path.join(tmpdir(), 'operator-find-')) })
afterEach(() => rm(home, { recursive: true, force: true }))

/** Puts a stand-in for npx and its node there. */
async function put(folder: string, version: string) {
  const dir = path.join(home, folder)
  await mkdir(dir, { recursive: true })
  for (const [name, says] of [['node', `v${version}`], ['npx', '10.0.0']]) {
    await writeFile(path.join(dir, name), `#!/bin/sh\necho ${says}\n`)
    await chmod(path.join(dir, name), 0o755)
  }
  return path.join(dir, 'npx')
}
const find = (over: Parameters<typeof findProgram>[1] = {}) =>
  findProgram('npx', { asks: 'node', least: '22.20.0', env: { PATH: path.join(home, 'path') }, home, usual: [path.join(home, 'usual')], ...over })

// Operator doesn't look for programs on Windows yet.
describe.skipIf(process.platform === 'win32')('findProgram', () => {
  it('finds it in a usual folder when the PATH has only the system\'s', async () => {
    const npx = await put('usual', '24.1.0')
    expect(await findProgram('npx', { asks: 'node', env: { PATH: path.join(home, 'nothing') }, home, usual: [path.join(home, 'usual')] })).toEqual({ path: npx, version: '24.1.0' })
  })
  it('prefers the PATH', async () => {
    await put('usual', '24.1.0')
    expect(await find()).toMatchObject({ version: '24.1.0' })
    expect(await put('path', '22.20.0')).toBe((await find() as { path: string }).path)
  })
  it('goes on looking after one that is too old, and says so if there is no other', async () => {
    await put('path', '20.9.0')
    expect(await find()).toEqual({ problem: 'too-old', found: '20.9.0' })
    await put('usual', '22.21.0')
    expect(await find()).toMatchObject({ version: '22.21.0' })
  })
  it('uses only the one that the person set', async () => {
    await put('path', '24.0.0')
    const mine = await put('mine', '23.0.0')
    expect(await find({ set: mine })).toEqual({ path: mine, version: '23.0.0' })
    expect(await find({ set: path.join(home, 'gone/npx') })).toEqual({ problem: 'missing' })
  })
  it('takes the newest that nvm has', async () => {
    // Newer than any that this computer could have in the folders before it.
    for (const version of ['99.2.0', '99.10.0', '9.0.0']) await put(`.nvm/versions/node/v${version}/bin`, version)
    expect(await findProgram('npx', { asks: 'node', least: '99.0.0', env: { PATH: '' }, home })).toMatchObject({ version: '99.10.0' })
  })
  it('never looks in a relative folder of the PATH', async () => {
    expect(await find({ env: { PATH: '.' }, usual: [] })).toEqual({ problem: 'missing' })
  })
})
