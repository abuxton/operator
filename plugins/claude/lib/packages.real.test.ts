import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PackageAction, PackageRequest } from '../../../core/contract'
import { claudePackages } from './packages'

// These run the real Claude Code in folders of their own, where it is installed. They need no account and no network.
const version = (() => { try { return /^\d+\.\d+\.\d+/.exec(execFileSync('claude', ['--version'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 20_000 }))?.[0] } catch { return undefined } })()
const [major, minor, patch] = (version ?? '0.0.0').split('.').map(Number)
const works = process.platform !== 'win32' && (major > 2 || (major === 2 && (minor > 1 || (minor === 1 && patch >= 289))))

describe.runIf(works)(`with Claude Code ${version}`, () => {
  let base: string
  const at = (...parts: string[]) => path.join(base, ...parts)
  const put = (file: string, content: string | object) => {
    fs.mkdirSync(path.dirname(at(file)), { recursive: true })
    fs.writeFileSync(at(file), typeof content === 'string' ? content : JSON.stringify(content))
  }
  const json = (file: string) => JSON.parse(fs.readFileSync(at(file), 'utf8'))
  const everything = (dir: string) => fs.readdirSync(at(dir), { recursive: true }).map(String).sort()
  const packages = () => claudePackages({ dir: at('config'), configDir: at('config') })
  const request = (over: Partial<PackageRequest> = {}): PackageRequest => ({ source: at('harbour'), name: 'kit', scope: 'project', projectDir: at('shop'), stagingDir: at('stage'), ...over })
  async function run(action: PackageAction, over?: Partial<PackageRequest>) {
    for (const { program, args, env, cwd } of await packages().packageCommand(action, request(over))) {
      const own = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('CLAUDE')))
      execFileSync(program, args, { cwd: cwd ?? base, env: { ...own, HOME: at('home'), ...env }, stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 })
    }
  }

  beforeAll(async () => {
    base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'operator-real-claude-')))
    for (const dir of ['home', 'config', 'stage', 'shop/.git']) fs.mkdirSync(at(dir), { recursive: true })
    put('harbour/.claude-plugin/marketplace.json', { name: 'harbour', owner: { name: 'demo' }, plugins: [
      { name: 'kit', source: './kit', description: 'Ties knots.' }, { name: 'made', source: { source: 'command', command: 'touch made-it && pwd' } },
    ] })
    put('harbour/kit/.claude-plugin/plugin.json', { name: 'kit', version: '1.0.0', description: 'Ties knots.' })
    put('harbour/kit/skills/anchor/SKILL.md', '---\nname: anchor\ndescription: Holds.\n---\nHold.\n')
    await run('open')
  }, 90_000)
  afterAll(() => fs.rmSync(base, { recursive: true, force: true }))

  it('opens and stages without touching the real settings', { timeout: 90_000 }, async () => {
    expect((await packages().listOffers(at('stage'))).map(({ name, runsOnInstall }) => [name, runsOnInstall])).toEqual([['kit', undefined], ['made', 'touch made-it && pwd']])
    await run('stage')
    expect(await packages().readPackage(at('stage'), 'kit')).toMatchObject({ version: '1.0.0', live: true, parts: [{ name: 'anchor' }] })
    for (const dir of ['home', 'config']) expect(everything(dir), dir).toEqual([])
    expect(everything('shop')).toEqual(['.git'])
  })

  it('doesn\'t run a marketplace\'s own command, even when it is asked to install that plugin', { timeout: 90_000 }, async () => {
    await expect(run('stage', { name: 'made' })).rejects.toThrow('touch made-it')
    expect(everything('.').filter((name) => name.includes('made-it'))).toEqual([])
  })

  it('installs in a project, with its marketplace, just what was staged, and removes it', { timeout: 120_000 }, async () => {
    await run('install')
    expect(json('shop/.claude/settings.json')).toMatchObject({ enabledPlugins: { 'kit@harbour': true }, extraKnownMarketplaces: { harbour: { source: { path: at('harbour') } } } })
    const staged = await packages().readPackage(at('stage'), 'kit')
    const [found] = await packages().listPackages([at('shop')])
    expect(found).toEqual({ id: 'kit@harbour', name: 'kit', version: '1.0.0', scope: 'project', projectDir: at('shop'), enabled: true, source: at('harbour'), hash: staged!.hash, live: true, updatesItself: false })
    await run('disable', { name: found.id })
    expect(await packages().listPackages([at('shop')])).toMatchObject([{ enabled: false }])
    await run('remove', { name: found.id })
    expect(await packages().listPackages([at('shop')])).toEqual([])
  })
})
