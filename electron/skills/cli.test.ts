import { chmod, mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createSkillsCli } from './cli'

let dir = ''
beforeAll(async () => { dir = await realpath(await mkdtemp(path.join(tmpdir(), 'operator-cli-'))) })
afterAll(() => rm(dir, { recursive: true, force: true }))

async function standIn(name: string, version: string, script: string) {
  const bin = path.join(dir, name)
  await mkdir(bin, { recursive: true })
  await writeFile(path.join(bin, 'node'), `#!/bin/sh\necho v${version}\n`)
  await writeFile(path.join(bin, 'npx'), `#!/bin/sh\n${script}\n`)
  await Promise.all(['node', 'npx'].map((file) => chmod(path.join(bin, file), 0o755)))
  return createSkillsCli({ npxPath: () => path.join(bin, 'npx'), folder: path.join(dir, 'own') })
}

describe.skipIf(process.platform === 'win32')('createSkillsCli', () => {
  it('runs in the folder it is given, but lets npx look only in ours', async () => {
    const cli = await standIn('good', '24.0.0', 'echo "$PWD|$*|$npm_config_ignore_scripts" >&2; echo "[]"')
    const { results, said } = await cli.run({ do: 'check', skills: [], everywhere: false }, { cwd: dir })
    expect(results).toEqual([])
    expect(said).toBe(`${dir}|--prefix ${path.join(dir, 'own')} -y skills@1.13.1 check -p --json --no-telemetry|true\n`)
  })
  it('runs nothing with a Node that is too old', async () => {
    const cli = await standIn('old', '20.0.0', 'touch "$0.ran"; echo "[]"')
    expect(await cli.find()).toEqual({ problem: 'too-old', found: '20.0.0' })
    await expect(cli.run({ do: 'check', skills: [], everywhere: true }, { cwd: dir })).rejects.toThrow('22.20.0 or later')
  })
})
