import fs from 'node:fs/promises'
import path from 'node:path'
import type { InstalledPackage, PackageContents, PackageMethods, PackagePart, PackageRequest, PackageRun, PackageStep } from '../../../core/contract'
import { projectFolders, readFolder } from '../../../core/skill-folders'

type Json = Record<string, unknown>
const isObject = (value: unknown): value is Json => value !== null && typeof value === 'object' && !Array.isArray(value)
const asObject = (value: unknown): Json => (isObject(value) ? value : {})
const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value])
const text = (value: unknown): string => (typeof value === 'string' ? value : '')
const parse = (json: string | null | undefined): Json => { try { return asObject(JSON.parse(json ?? '')) } catch { return {} } }
const readJson = async (file: string): Promise<Json> => parse(await fs.readFile(file, 'utf8').catch(() => ''))
/** One line, without characters that hide or turn text round. */
const plain = (value: unknown, most: number) => text(value).replace(/\p{Cf}/gu, '').replace(/[\p{Cc}\s]+/gu, ' ').trim().slice(0, most)
const isName = (name: string) => /^[A-Za-z0-9][\w.-]{0,199}$/.test(name)
const isInside = (root: string, target: string) => target === root || target.startsWith(root + path.sep)

/** Claude Code writes these into a plugin's folder itself. */
const ITS_OWN = ['.in_use', '.orphaned_at']
const LIMITS = { most: 1400, bytes: 15 * 1024 * 1024 }
/** With one of these beside a package.json, Claude Code fetches the packages that it lists. */
const LOCKS = ['bun.lock', 'npm-shrinkwrap.json', 'package-lock.json']
/** What an entry of a marketplace can add to its plugin. */
const ADDED = ['commands', 'agents', 'skills', 'hooks', 'mcpServers', 'lspServers', 'monitors', 'workflows', 'experimental', 'dependencies', 'strict']
const MANIFEST = '.claude-plugin/plugin.json'
/** What an entry adds is shown as a file of this name. */
const ENTRY = 'marketplace.json, what it says about this plugin'
/** Anthropic's own marketplaces that Claude Code keeps up to date unless it is told not to. */
const UPDATED = new Set(['claude-code-marketplace', 'claude-code-plugins', 'claude-plugins-official', 'anthropic-marketplace', 'anthropic-plugins', 'agent-skills', 'anthropic-agent-skills', 'life-sciences', 'claude-for-legal', 'claude-for-financial-services', 'financial-services-plugins', 'claude-tag-plugins'])

interface Market { name: string; source: Json; root: string; updatesItself: boolean; entries: Json[] }

/** What a marketplace was added with, as `marketplace add` takes it. */
function sourceText({ source, repo, url, path: folder, ref }: Json): string | undefined {
  const base = { github: repo, git: url, url, directory: folder, file: folder }[text(source)]
  return text(base) ? `${text(base)}${text(ref) && `#${text(ref)}`}` : undefined
}
const sameSource = (a: string, b: string) => {
  const short = (each: string) => each.replace(/^https:\/\/github\.com\//i, '').replace(/\.git(?=#|$)/, '').replace(/\/+$/, '').toLowerCase()
  return short(a) === short(b) || path.resolve(a) === path.resolve(b)
}

/** The marketplaces that a data folder of Claude Code's has. One whose file can't be read has a `problem` in its place. */
async function marketsIn(dir: string): Promise<(Market & { problem?: string })[]> {
  const [known, { extraKnownMarketplaces }] = await Promise.all([readJson(path.join(dir, 'plugins/known_marketplaces.json')), readJson(path.join(dir, 'settings.json'))])
  return Promise.all(Object.entries(known).filter(([name]) => name !== '__proto__').map(async ([name, value]) => {
    const { source: from, installLocation, autoUpdate } = asObject(value)
    const source = asObject(from)
    const said = [asObject(asObject(extraKnownMarketplaces)[name]).autoUpdate, autoUpdate].find((each) => typeof each === 'boolean')
    const market: Market = { name, source, root: text(installLocation), updatesItself: said === undefined ? UPDATED.has(name) : said === true, entries: [] }
    try {
      const isFile = (await fs.stat(market.root)).isFile()
      const file = await fs.realpath(isFile ? market.root : path.join(market.root, text(source.path) && source.source !== 'directory' ? text(source.path) : '.claude-plugin/marketplace.json'))
      // It is in Claude Code's own folder, or in the one that the person named. A link may not lead anywhere else.
      const own = source.source === 'directory' ? text(source.path) : dir
      if (!isInside(await fs.realpath(own), file)) throw new Error('it is a link that leads out of its folder')
      const { plugins } = asObject(JSON.parse(await fs.readFile(file, 'utf8')))
      if (!Array.isArray(plugins)) throw new Error('it has no list of plugins')
      market.entries = plugins.filter(isObject)
      return market
    } catch (error) {
      return { ...market, problem: `The marketplace.json of ${name} couldn't be read: ${(error as Error).message}` }
    }
  }))
}

/** The command that Claude Code would run on this computer to get the plugin. */
function commandOf({ source, headersHelper }: Json): string | undefined {
  const { source: kind, command } = asObject(source)
  if (kind === 'command') return text(command) || 'a command that its marketplace doesn\'t show'
  return text(headersHelper) || undefined
}

const joined = ({ command, args }: Json) => [text(command), ...asList(args).map((arg) => (/^[\w@%+=:,./${}-]+$/.test(String(arg)) ? String(arg) : JSON.stringify(arg)))].filter(Boolean).join(' ')

/** What a list of hooks runs, by its event. */
function hooksIn(events: unknown, file: string): PackageRun[] {
  return Object.entries(asObject(events)).flatMap(([event, groups]) => asList(groups).map(asObject).flatMap(({ matcher, hooks }) => asList(hooks).map(asObject).map((hook): PackageRun => ({
    kind: 'hook', name: [event, text(matcher)].filter(Boolean).join(', '), file,
    command: joined(hook) || text(hook.url) || text(hook.prompt) || JSON.stringify(hook),
  }))))
}
function serversIn(servers: unknown, file: string, kind: 'mcp' | 'lsp'): PackageRun[] {
  return Object.entries(asObject(servers)).flatMap(([name, value]) => {
    const server = asObject(value)
    return [
      { kind, name, command: joined(server) || text(server.url) || JSON.stringify(server), file },
      ...(text(server.headersHelper) ? [{ kind, name: `${name}, before it connects`, command: text(server.headersHelper), file }] : []),
    ]
  })
}
const monitorsIn = (list: unknown, file: string): PackageRun[] => asList(list).map(asObject).map(({ name, command, when }) => ({
  kind: 'monitor', name: [text(name), text(when)].filter(Boolean).join(', '), command: text(command) || 'nothing that it says', file,
}))

/** Everything in a plugin's folder, and what its marketplace adds to it. */
async function readPlugin(root: string, entry: Json, market: Market, version?: string): Promise<PackageContents> {
  const names = await fs.readdir(root)
  const live = isLive(market, entry)
  // It downloads nothing into a folder that it reads in place.
  const fetched = !live && names.includes('package.json') ? LOCKS.find((name) => names.includes(name)) : undefined
  const read = await readFolder(root, { ...LIMITS, skip: [...ITS_OWN, ...(fetched ? ['node_modules'] : [])] })
  const files = [...read.files]
  const added = Object.fromEntries(ADDED.flatMap((key) => (entry[key] === undefined ? [] : [[key, entry[key]]])))
  let { hash } = read
  if (Object.keys(added).length) {
    const json = JSON.stringify(added, null, 2)
    files.push({ name: ENTRY, size: json.length, text: json })
    hash &&= `${hash}-${Buffer.from(await crypto.subtle.digest('SHA-256', Buffer.from(json))).toString('hex').slice(0, 24)}`
  }
  const byName = new Map(files.map((file) => [file.name, file.text]))
  const manifest = parse(byName.get(MANIFEST))

  /** A path in a manifest, as the name of a file here. */
  const at = (value: unknown) => path.posix.normalize(text(value)).replace(/^\.?\//, '').replace(/\/$/, '')
  const under = (value: unknown, ending: string) => {
    const name = at(value)
    return files.map((file) => file.name).filter((file) => file.endsWith(ending) && (file === name || name === '.' || name === '' || file.startsWith(`${name}/`)))
  }
  /** What the manifest and the marketplace say under a name, each with the file that says it. */
  const said = (key: string): [value: unknown, file: string][] => [
    ...[manifest[key], asObject(manifest.experimental)[key]].flatMap(asList).map((value): [unknown, string] => [value, MANIFEST]),
    ...[added[key], asObject(added.experimental)[key]].flatMap(asList).map((value): [unknown, string] => [value, ENTRY]),
  ]
  /** The files that hold something: the usual one and those that are named. And what stands in the manifest itself. */
  const places = (usual: string, key: string) => {
    const all = said(key)
    return {
      files: [...new Set([usual, ...all.flatMap(([value]) => (typeof value === 'string' ? [at(value)] : []))])].filter((name) => byName.has(name)),
      inline: all.filter(([value]) => isObject(value)) as [Json, string][],
      elsewhere: all.filter(([value]) => typeof value === 'string' && !byName.get(at(value))) as [string, string][],
    }
  }

  const runs: PackageRun[] = []
  const hooks = places('hooks/hooks.json', 'hooks')
  for (const file of hooks.files) {
    const { hooks: events, modules } = parse(byName.get(file))
    runs.push(...hooksIn(events, file), ...asList(modules).map((each): PackageRun => ({ kind: 'mod', name: '', command: path.posix.join(path.posix.dirname(file), text(each)), file })))
  }
  for (const [events, file] of hooks.inline) runs.push(...hooksIn(events, file))
  const monitors = places('monitors/monitors.json', 'monitors')
  for (const file of monitors.files) { try { runs.push(...monitorsIn(JSON.parse(byName.get(file) ?? ''), file)) } catch { /* Claude Code can't read it either. */ } }
  for (const [monitor, file] of monitors.inline) runs.push(...monitorsIn([monitor], file))
  for (const [usual, key, kind] of [['.mcp.json', 'mcpServers', 'mcp'], ['.lsp.json', 'lspServers', 'lsp']] as const) {
    const servers = places(usual, key)
    for (const file of servers.files) {
      const all = parse(byName.get(file))
      runs.push(...serversIn(isObject(all[key]) ? all[key] : all, file, kind))
    }
    for (const [all, file] of servers.inline) runs.push(...serversIn(all, file, kind))
    // A bundle, which is a program in an archive or behind an address.
    for (const [bundle, file] of servers.elsewhere) runs.push({ kind, name: 'a bundle', command: bundle, file })
  }
  runs.push(...files.filter(({ name }) => name.startsWith('bin/')).map(({ name }): PackageRun => ({ kind: 'program', name: path.posix.basename(name), command: name, file: name })))

  /** When others are named, Claude Code passes over some of the usual folders. Those show all the same. */
  const filesOf = (usual: string, key: string, ending: string) => {
    const named = said(key).flatMap(([value]) => (typeof value === 'string' ? under(value, ending) : Object.values(asObject(value)).flatMap((each) => (text(asObject(each).source) ? under(asObject(each).source, ending) : []))))
    return [...new Set([...under(usual, ending), ...named])]
  }
  runs.push(...filesOf('workflows', 'workflows', '.js').map((file): PackageRun => ({ kind: 'workflow', name: path.posix.basename(file, '.js'), command: file, file })))

  const skillFolders = ['skills', ...said('skills').map(([value]) => at(value))]
  const skills = files.map(({ name }) => name).filter((name) => path.posix.basename(name) === 'SKILL.md'
    && (name === 'SKILL.md' || skillFolders.some((folder) => name === `${folder}/SKILL.md` || path.posix.dirname(path.posix.dirname(name)) === (folder || '.'))))
  const part = (kind: PackagePart['kind'], ending: string) => (file: string): PackagePart => ({ kind, name: path.posix.basename(file, ending) || file, file })
  const inText = said('commands').flatMap(([value, file]) => Object.entries(asObject(value)).filter(([, each]) => text(asObject(each).content)).map(([name]): PackagePart => ({ kind: 'command', name: name || 'command', file })))
  return {
    name: text(entry.name) || text(manifest.name) || path.basename(root),
    ...(version || text(manifest.version) || text(entry.version) ? { version: plain(version || text(manifest.version) || entry.version, 200) } : {}),
    description: plain(entry.description ?? manifest.description, 2000),
    files, hash,
    runs: runs.map((run) => ({ ...run, name: plain(run.name, 300), command: run.command.slice(0, 8000) })),
    parts: [
      ...skills.map((file): PackagePart => ({ kind: 'skill', name: file === 'SKILL.md' ? text(entry.name) || 'skill' : path.posix.basename(path.posix.dirname(file)), file })),
      ...filesOf('commands', 'commands', '.md').map(part('command', '.md')), ...inText,
      ...filesOf('agents', 'agents', '.md').map(part('agent', '.md')),
    ],
    brings: [...new Set([...asList(manifest.dependencies), ...asList(entry.dependencies)]
      .map((each) => plain(typeof each === 'string' ? each : [asObject(each).name, asObject(each).marketplace].filter(Boolean).join('@'), 300)).filter(Boolean))],
    ...(fetched && { downloads: `Claude Code also downloads the packages that its ${fetched} lists, from npm. They aren't shown here.` }),
    ...(live && { live: true as const }),
    updatesItself: market.updatesItself,
  }
}

/** From a marketplace that is a folder here, Claude Code reads the plugins that are in it where they are. */
const isLive = ({ source }: Pick<Market, 'source'>, { source: from }: Json) => source.source === 'directory' && typeof from === 'string'

interface Install { scope: string; root: string; projectDir?: string; version?: string }
async function installedIn(dir: string): Promise<Map<string, Install[]>> {
  const { plugins } = await readJson(path.join(dir, 'plugins/installed_plugins.json'))
  return new Map(Object.entries(asObject(plugins)).map(([id, all]) => [id, asList(all).map(asObject).filter(({ installPath }) => text(installPath)).map(({ scope, installPath, projectPath, version }) => ({
    scope: text(scope) || 'user', root: text(installPath), version: text(version) || undefined, ...(text(projectPath) && { projectDir: path.resolve(text(projectPath)) }),
  }))]))
}
const splitId = (id: string): [name: string, market: string] => { const at = id.lastIndexOf('@'); return at < 0 ? [id, ''] : [id.slice(0, at), id.slice(at + 1)] }

/** Claude Code's plugins. `configDir` is set when its data isn't in the usual folder, so that the command finds it too. */
export function claudePackages({ dir, configDir }: { dir: string; configDir?: string }): PackageMethods {
  async function theOne(stagingDir: string): Promise<Market> {
    const [market] = await marketsIn(stagingDir)
    if (!market) throw new Error('There is no marketplace there')
    if (market.problem) throw new Error(market.problem)
    return market
  }

  return {
    async packageCommand(action, { source, name, scope, projectDir, stagingDir, deleteData }: PackageRequest): Promise<PackageStep[]> {
      const staging = action === 'open' || action === 'stage'
      const step = (...args: string[]): PackageStep => ({
        program: 'claude', args: ['plugin', ...args, '--json'],
        // Operator updates nothing behind the person's back, and neither does what it starts.
        env: { DISABLE_AUTOUPDATER: '1', ...(staging ? { CLAUDE_CONFIG_DIR: stagingDir! } : configDir ? { CLAUDE_CONFIG_DIR: configDir } : {}) },
        ...(staging ? { cwd: stagingDir } : scope === 'project' ? { cwd: projectDir } : {}),
      })
      if (staging && !stagingDir) throw new Error('There is no staging folder')
      if (scope === 'project' && !projectDir) throw new Error('No project was named')
      if (source.startsWith('-')) throw new Error("This isn't a source")
      if (action === 'open') return [step('marketplace', 'add', source)]
      if (action === 'stage' || action === 'install') {
        if (!isName(name)) throw new Error(`Claude Code can't install a plugin called ${JSON.stringify(name)}`)
        const market = await theOne(stagingDir ?? '')
        const id = `${name}@${market.name}`
        if (action === 'stage') return [step('install', id, '--scope', 'user')]
        const taken = (await marketsIn(dir)).find((each) => each.name === market.name)
        const from = taken && sourceText(taken.source)
        if (taken && (!from || !sameSource(from, sourceText(market.source) ?? source))) throw new Error(`Claude Code already has another marketplace called ${market.name}${from ? `, from ${from}` : ''}. It can't have two of one name.`)
        // Adding one that is there already doesn't fetch it again, so an old version would come.
        return [step('marketplace', 'add', source, '--scope', scope), ...(taken ? [step('marketplace', 'update', market.name)] : []), step('install', id, '--scope', scope)]
      }
      const [plugin, market] = splitId(name)
      if (!isName(plugin) || !isName(market)) throw new Error(`Claude Code has no plugin called ${JSON.stringify(name)}`)
      if (action === 'update') return [step('marketplace', 'update', market), step('update', name, '--scope', scope)]
      if (action === 'disable') return [step('disable', name, '--scope', scope)]
      return [step('uninstall', name, '--scope', scope, ...(deleteData ? [] : ['--keep-data']))]
    },

    async listOffers(stagingDir) {
      const { entries } = await theOne(stagingDir)
      return entries.filter(({ name }) => isName(text(name))).map((entry) => {
        const command = commandOf(entry)
        return { name: text(entry.name), description: plain(entry.description, 2000), ...(command && { runsOnInstall: command.slice(0, 4000) }) }
      })
    },

    async readPackage(stagingDir, name) {
      const market = await theOne(stagingDir)
      const entry = market.entries.find((each) => each.name === name)
      const [install] = (await installedIn(stagingDir)).get(`${name}@${market.name}`) ?? []
      if (!entry || !install) return null
      const root = await fs.realpath(install.root).catch(() => undefined)
      if (!root || !isInside(await fs.realpath(stagingDir), root)) return null
      return readPlugin(root, entry, market, install.version)
    },

    async listPackages(projectDirs) {
      const [installed, markets, own, folders] = await Promise.all([installedIn(dir), marketsIn(dir), readJson(path.join(dir, 'settings.json')), Promise.all(projectDirs.map(projectFolders))])
      const projects = new Set(folders.flat())
      const found: InstalledPackage[] = []
      for (const [id, installs] of installed) {
        const [name, marketName] = splitId(id)
        const market = markets.find((each) => each.name === marketName)
        for (const { scope, root, projectDir, version } of installs) {
          if (!name || (projectDir && !projects.has(projectDir))) continue
          const switches = [own, ...await Promise.all((projectDir ? ['settings.json', 'settings.local.json'] : []).map((file) => readJson(path.join(projectDir!, '.claude', file))))]
          const entry = market?.entries.find((each) => each.name === name) ?? { name }
          const contents = await readPlugin(root, entry, market ?? { name: marketName, source: {}, root: '', updatesItself: false, entries: [] }, version).catch(() => undefined)
          const source = market && sourceText(market.source)
          found.push({
            id, name, ...(version && { version }),
            scope: scope === 'user' || (scope === 'project' && projectDir) ? scope as 'user' | 'project' : 'other',
            ...(projectDir && { projectDir }),
            enabled: switches.map(({ enabledPlugins }) => asObject(enabledPlugins)[id]).filter((each) => typeof each === 'boolean').at(-1) === true,
            ...(source && !commandOf(entry) && { source }),
            hash: contents?.hash ?? '',
            ...(contents?.live && { live: true as const }),
            updatesItself: market?.updatesItself ?? false,
          })
        }
      }
      return found
    },
  }
}
