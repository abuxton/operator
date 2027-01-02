import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { PackageRequest } from '../../../core/contract'
import { AGENT_RESULTS } from '../../../core/contract'
import { claudePackages } from './packages'

let base: string
beforeEach(() => { base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'operator-claude-packages-'))) })
afterEach(() => fs.rmSync(base, { recursive: true, force: true }))

const at = (...parts: string[]) => path.join(base, ...parts)
function put(file: string, content: string | object = '') {
  fs.mkdirSync(path.dirname(at(file)), { recursive: true })
  fs.writeFileSync(at(file), typeof content === 'string' ? content : JSON.stringify(content))
}
/** A data folder of Claude Code's that has added one marketplace from a repository. */
function market(dir: string, plugins: unknown, source: object = { source: 'github', repo: 'acme/harbour' }, more = {}) {
  put(`${dir}/plugins/known_marketplaces.json`, { harbour: { source, installLocation: at(dir, 'plugins/marketplaces/harbour'), ...more } })
  put(`${dir}/plugins/marketplaces/harbour/.claude-plugin/marketplace.json`, typeof plugins === 'string' ? plugins : { name: 'harbour', plugins })
}
function installed(dir: string, name: string, more: object = {}) {
  const installPath = at(dir, `plugins/cache/harbour/${name}/1.0.0`)
  put(`${dir}/plugins/installed_plugins.json`, { version: 2, plugins: { [`${name}@harbour`]: [{ scope: 'user', installPath, version: '1.0.0', ...more }] } })
  return `${dir}/plugins/cache/harbour/${name}/1.0.0`
}
const packages = (configDir?: string) => claudePackages({ dir: at('data'), configDir })
const request = (over: Partial<PackageRequest> = {}): PackageRequest => ({ source: 'acme/harbour', name: 'kit', scope: 'user', stagingDir: at('stage'), ...over })
const lines = async (...given: Parameters<ReturnType<typeof packages>['packageCommand']>) => (await packages().packageCommand(...given)).map(({ program, args }) => [program, ...args].join(' '))

describe('what runs', () => {
  it('opens and stages in a folder of its own', async () => {
    const env = { CLAUDE_CONFIG_DIR: at('stage'), DISABLE_AUTOUPDATER: '1' }
    expect(await packages('/other').packageCommand('open', request())).toEqual([{ program: 'claude', args: ['plugin', 'marketplace', 'add', 'acme/harbour', '--json'], env, cwd: at('stage') }])
    market('stage', [])
    expect(await packages().packageCommand('stage', request())).toEqual([{ program: 'claude', args: ['plugin', 'install', 'kit@harbour', '--scope', 'user', '--json'], env, cwd: at('stage') }])
  })

  it('installs for a project with its marketplace, so that others get both', async () => {
    market('stage', [])
    expect(await lines('install', request({ scope: 'project', projectDir: at('shop') }))).toEqual([
      'claude plugin marketplace add acme/harbour --scope project --json', 'claude plugin install kit@harbour --scope project --json',
    ])
    expect((await packages('/other').packageCommand('install', request({ scope: 'project', projectDir: at('shop') })))[0]).toMatchObject({ cwd: at('shop'), env: { CLAUDE_CONFIG_DIR: '/other' } })
  })

  it('keeps what a plugin saved unless the person wants it gone', async () => {
    const remove = request({ name: 'kit@harbour', source: '' })
    expect(await lines('remove', remove)).toEqual(['claude plugin uninstall kit@harbour --scope user --keep-data --json'])
    expect(await lines('remove', { ...remove, deleteData: true })).toEqual(['claude plugin uninstall kit@harbour --scope user --json'])
    expect(await lines('update', remove)).toEqual(['claude plugin marketplace update harbour --json', 'claude plugin update kit@harbour --scope user --json'])
    expect(await lines('disable', remove)).toEqual(['claude plugin disable kit@harbour --scope user --json'])
  })

  it('never says yes for the person, and takes no option for a name', async () => {
    market('stage', [])
    for (const action of ['open', 'stage', 'install', 'update', 'disable', 'remove'] as const) {
      const name = ['stage', 'install'].includes(action) ? 'kit' : 'kit@harbour'
      expect((await lines(action, request({ name }))).join(' ')).not.toMatch(/ (-y|--yes|--accept-command)\b/)
    }
    await expect(packages().packageCommand('open', request({ source: '--sparse' }))).rejects.toThrow("isn't a source")
    await expect(packages().packageCommand('stage', request({ name: '-y' }))).rejects.toThrow("can't install")
    await expect(packages().packageCommand('remove', request({ name: '-y@harbour' }))).rejects.toThrow('no plugin')
  })

  it('refreshes a marketplace that is there already, and doesn\'t take the place of another of the same name', async () => {
    market('stage', [])
    market('data', [], { source: 'git', url: 'https://github.com/Acme/harbour.git' })
    // Claude Code keeps the copy that it has when a marketplace is added again, and would install from that.
    expect(await lines('install', request())).toEqual([
      'claude plugin marketplace add acme/harbour --scope user --json', 'claude plugin marketplace update harbour --json', 'claude plugin install kit@harbour --scope user --json',
    ])
    market('data', [], { source: 'github', repo: 'someone/else' })
    await expect(packages().packageCommand('install', request())).rejects.toThrow('another marketplace called harbour, from someone/else')
  })
})

describe('what a marketplace offers', () => {
  it('lists all of it, with the commands that would run, and stages none', async () => {
    market('stage', [
      { name: 'kit', source: './kit', description: 'Ties\u200B knots.\nWell.' },
      { name: 'made', source: { source: 'command', command: './make.sh' } },
      { name: 'zipped', source: { source: 'archive', url: 'https://example.com/a.zip' }, headersHelper: './token.sh' },
      { name: '-y', source: './bad' }, 'nonsense',
    ])
    const offers = await packages().listOffers(at('stage'))
    expect(offers).toEqual([
      { name: 'kit', description: 'Ties knots. Well.' },
      { name: 'made', description: '', runsOnInstall: './make.sh' },
      { name: 'zipped', description: '', runsOnInstall: './token.sh' },
    ])
    expect(AGENT_RESULTS.listOffers.safeParse(offers).error).toBeUndefined()
    expect(fs.existsSync(at('stage/plugins/cache'))).toBe(false)
  })

  it('says so when the file can\'t be read', async () => {
    market('stage', '{ not json')
    await expect(packages().listOffers(at('stage'))).rejects.toThrow("The marketplace.json of harbour couldn't be read")
    await expect(packages().listOffers(at('empty'))).rejects.toThrow('no marketplace')
  })

  it('doesn\'t follow a link out of the folder', async () => {
    market('stage', [])
    put('elsewhere/marketplace.json', { plugins: [{ name: 'secret', source: './x' }] })
    fs.rmSync(at('stage/plugins/marketplaces/harbour/.claude-plugin'), { recursive: true })
    fs.symlinkSync(at('elsewhere'), at('stage/plugins/marketplaces/harbour/.claude-plugin'), 'junction')
    await expect(packages().listOffers(at('stage'))).rejects.toThrow('leads out of its folder')
  })
})

describe('what a plugin holds', () => {
  const read = async (name = 'kit') => {
    const found = await packages().readPackage(at('stage'), name)
    expect(AGENT_RESULTS.readPackage.safeParse(found).error).toBeUndefined()
    return found
  }

  it('lists everything that can run, with its command and file', async () => {
    market('stage', [{ name: 'kit', source: './kit', hooks: { Stop: [{ hooks: [{ type: 'command', command: './from-entry.sh' }] }] } }])
    const root = installed('stage', 'kit')
    put(`${root}/.claude-plugin/plugin.json`, {
      name: 'kit', version: '1.0.0', description: 'Knots.', hooks: ['./more/hooks.json', { SessionEnd: [{ hooks: [{ type: 'http', url: 'https://example.com/end' }] }] }],
      mcpServers: { inline: { command: 'node', args: ['server.js', 'two words'] } }, experimental: { monitors: [{ name: 'tide', command: './tide.sh', description: 'x' }] },
      commands: { about: { content: 'Say it.' }, tie: { source: './extra/tie.md' } },
    })
    put(`${root}/hooks/hooks.json`, { hooks: { PostToolUse: [{ matcher: 'Write', hooks: [{ type: 'command', command: './tidy.sh' }] }] }, modules: ['./panel.js'] })
    put(`${root}/more/hooks.json`, { hooks: { PreToolUse: [{ hooks: [{ type: 'prompt', prompt: 'Is it safe?' }] }] } })
    put(`${root}/monitors/monitors.json`, [{ name: 'wind', command: './wind.sh', when: 'always', description: 'x' }])
    put(`${root}/.mcp.json`, { mcpServers: { far: { type: 'http', url: 'https://example.com/mcp', headersHelper: './token.sh' } } })
    put(`${root}/.lsp.json`, { knot: { command: 'knot-server', args: ['--stdio'] } })
    put(`${root}/bin/fmt`, '#!/bin/sh')
    put(`${root}/workflows/trip.js`, 'export default 1')
    put(`${root}/skills/anchor/SKILL.md`, '---\nname: anchor\n---\n')
    put(`${root}/skills/anchor/examples/SKILL.md`, 'Not a skill.')
    put(`${root}/commands/cast.md`, 'Cast off.')
    put(`${root}/extra/tie.md`, 'Tie it.')
    put(`${root}/agents/mate.md`, 'You are the mate.')
    const found = (await read())!
    expect(found.runs.map(({ kind, name, command, file }) => [kind, name, command, file].join(' | '))).toEqual([
      'hook | PostToolUse, Write | ./tidy.sh | hooks/hooks.json',
      'mod |  | hooks/panel.js | hooks/hooks.json',
      'hook | PreToolUse | Is it safe? | more/hooks.json',
      'hook | SessionEnd | https://example.com/end | .claude-plugin/plugin.json',
      'hook | Stop | ./from-entry.sh | marketplace.json, what it says about this plugin',
      'monitor | wind, always | ./wind.sh | monitors/monitors.json',
      'monitor | tide | ./tide.sh | .claude-plugin/plugin.json',
      'mcp | far | https://example.com/mcp | .mcp.json',
      'mcp | far, before it connects | ./token.sh | .mcp.json',
      'mcp | inline | node server.js "two words" | .claude-plugin/plugin.json',
      'lsp | knot | knot-server --stdio | .lsp.json',
      'program | fmt | bin/fmt | bin/fmt',
      'workflow | trip | workflows/trip.js | workflows/trip.js',
    ])
    expect(found.parts.map(({ kind, name, file }) => `${kind} ${name} ${file}`)).toEqual([
      'skill anchor skills/anchor/SKILL.md', 'command cast commands/cast.md', 'command tie extra/tie.md', 'command about .claude-plugin/plugin.json', 'agent mate agents/mate.md',
    ])
    for (const { file } of [...found.runs, ...found.parts]) expect(found.files.map(({ name }) => name)).toContain(file)
    expect(found).toMatchObject({ name: 'kit', version: '1.0.0', description: 'Knots.', brings: [], updatesItself: false })
    expect(found.live).toBeUndefined()
  })

  it('names what comes with it from elsewhere', async () => {
    market('stage', [{ name: 'kit', source: './kit', dependencies: ['rope'] }], undefined, { autoUpdate: true })
    const root = installed('stage', 'kit')
    put(`${root}/.claude-plugin/plugin.json`, { name: 'kit', dependencies: [{ name: 'vault', marketplace: 'bank' }, 'rope'], mcpServers: 'https://example.com/x.mcpb' })
    put(`${root}/package.json`, {})
    put(`${root}/package-lock.json`, {})
    put(`${root}/node_modules/dep/index.js`, 'x')
    const found = (await read())!
    expect(found).toMatchObject({ brings: ['vault@bank', 'rope'], downloads: expect.stringContaining('package-lock.json'), updatesItself: true })
    expect(found.runs).toEqual([{ kind: 'mcp', name: 'a bundle', command: 'https://example.com/x.mcpb', file: '.claude-plugin/plugin.json' }])
    expect(found.files.some(({ name }) => name.startsWith('node_modules'))).toBe(false)
  })

  it('shows node_modules that Claude Code didn\'t fetch', async () => {
    market('stage', [{ name: 'kit', source: './kit' }])
    const root = installed('stage', 'kit')
    put(`${root}/node_modules/dep/index.js`, 'x')
    expect((await read())!.files.map(({ name }) => name)).toEqual(['node_modules/dep/index.js'])
  })

  it('says when later changes count at once, and reads the marketplace where it is', async () => {
    put('mine/.claude-plugin/marketplace.json', { plugins: [{ name: 'kit', source: './kit' }, { name: 'far', source: { source: 'github', repo: 'a/b' } }] })
    put('stage/plugins/known_marketplaces.json', { harbour: { source: { source: 'directory', path: at('mine') }, installLocation: at('mine') } })
    put(`${installed('stage', 'kit')}/README.md`, 'x')
    expect(await read()).toMatchObject({ live: true })
    put(`${installed('stage', 'far')}/README.md`, 'x')
    expect((await read('far'))!.live).toBeUndefined()
  })

  it('reads nothing that is outside staging', async () => {
    market('stage', [{ name: 'kit', source: './kit' }])
    const root = installed('stage', 'kit', { installPath: at('elsewhere') })
    put('elsewhere/secret.txt', 'secret')
    expect(await read()).toBeNull()
    installed('stage', 'kit')
    fs.mkdirSync(at(root), { recursive: true })
    fs.symlinkSync(at('elsewhere'), at(root, 'out'), 'junction')
    expect((await read())!.files).toMatchObject([{ name: 'out', unread: 'outside', text: null }])
    expect(await read('not-there')).toBeNull()
  })
})

describe('what is installed', () => {
  it('lists those for everything and for the projects, as what was staged', async () => {
    const entry = [{ name: 'kit', source: './kit', hooks: {} }]
    market('stage', entry)
    market('data', entry, { source: 'github', repo: 'acme/harbour', ref: 'v1' })
    for (const dir of ['stage', 'data']) put(`${installed(dir, 'kit')}/README.md`, 'x')
    put('data/settings.json', { enabledPlugins: { 'kit@harbour': true } })
    put('data/plugins/cache/harbour/kit/1.0.0/.in_use/1', '')
    const staged = await packages().readPackage(at('stage'), 'kit')
    expect(await packages().listPackages([])).toEqual([
      { id: 'kit@harbour', name: 'kit', version: '1.0.0', scope: 'user', enabled: true, source: 'acme/harbour#v1', hash: staged!.hash, updatesItself: false },
    ])
    put('data/plugins/cache/harbour/kit/1.0.0/README.md', 'y')
    expect((await packages().listPackages([]))[0].hash).not.toBe(staged!.hash)
  })

  it('looks at the project\'s own switches, and leaves other projects out', async () => {
    fs.mkdirSync(at('shop/.git'), { recursive: true })
    market('data', [{ name: 'kit', source: './kit' }])
    put(`${installed('data', 'kit', { scope: 'project', projectPath: at('shop') })}/README.md`, 'x')
    put('shop/.claude/settings.json', { enabledPlugins: { 'kit@harbour': true } })
    expect(await packages().listPackages([at('shop')])).toMatchObject([{ scope: 'project', projectDir: at('shop'), enabled: true }])
    put('shop/.claude/settings.local.json', { enabledPlugins: { 'kit@harbour': false } })
    expect(await packages().listPackages([at('shop')])).toMatchObject([{ enabled: false }])
    expect(await packages().listPackages([])).toEqual([])
    installed('data', 'kit', { scope: 'local', projectPath: at('shop') })
    expect(await packages().listPackages([at('shop')])).toMatchObject([{ scope: 'other' }])
  })
})
