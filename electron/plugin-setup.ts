import { mkdirSync } from 'node:fs'
import { mkdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { app, BrowserWindow, dialog, net, shell } from 'electron'
import { z } from 'zod'
import type { OperatorEvent } from '../core/api'
import { autoTagsFor } from '../core/auto-tags'
import type { ReadConfig } from '../core/config'
import { goneFromDisk, uncheckedCount } from '../core/history'
import { metaPatch } from '../core/session-meta'
import { parseSupport } from '../core/support'
import type { ConfigStore } from './config-store'
import { openHistoryStore } from './history-store'
import { handle } from './ipc'
import { openMetaStore } from './meta-store'
import { checkValues, valuesOf } from './plugin-settings'
import { discover } from './plugins/discover'
import { pluginDocument } from './plugins/document'
import { createHostManager } from './plugins/host-manager'
import { pluginList } from './plugins/list'
import { otherAgents } from './plugins/others'
import { spawnPlugin } from './plugins/spawn'
import { createReveal } from './reveal'
import { createSessionStore, type SessionStore } from './session-store'
import { openSkillStore } from './skill-store'
import { createSkills } from './skills'
import { createChanger } from './skills/change'
import { createSkillsCli } from './skills/cli'
import { searchSkills } from './skills/search'
import { createPackages } from './skills/packages'
import { createInstaller } from './skills/service'
import { createStager } from './skills/stage'
import { hasTray } from './tray'

interface Plugins {
  agents: { id: string; name: string }[]
  sessions: SessionStore
  start(): void
}

const BUNDLED = path.join(import.meta.dirname, 'plugins')

export type FoundPlugins = Awaited<ReturnType<typeof discover>>

export async function findPlugins(): Promise<FoundPlugins> {
  // The demo's invented sessions would be confusing next to real ones, so it has to be asked for.
  const found = await discover([BUNDLED], process.env.OPERATOR_DEMO === '1' ? [] : ['demo'])
  for (const { folder, reason } of found.refused) console.error(`Plugin ${folder} was refused: ${reason}`)
  return found
}

/** Prepares the plugins, answers the windows' questions about them, and returns the agents, their sessions and what starts them. */
export async function setUpPlugins(
  { packages, refused }: FoundPlugins,
  config: ConfigStore,
  userData: string,
  window: () => BrowserWindow | null,
  send: (event: OperatorEvent) => void,
  /** Whether the computer is locked. */
  isAway: () => boolean,
  /** The person opened a session. */
  onOpened: (key: string) => void,
): Promise<Plugins> {
  const metaFolder = path.join(userData, 'meta')
  const meta = await openMetaStore(metaFolder)
  const historyFolder = path.join(userData, 'history')
  const history = await openHistoryStore(historyFolder)
  const fieldsOf = (platformId: string) => packages.flatMap(({ manifest }) => manifest.contributes)
    .flatMap((item) => (item.kind === 'platform' && item.id === platformId ? item.settings ?? [] : []))
  const valuesIn = (settings: ReadConfig['plugins']['settings'], id: string) => valuesOf(fieldsOf(id), settings[id], homedir())
  const host = createHostManager({
    packages,
    disabled: config.plugins().off,
    platform: process.platform,
    dataDir: (id) => {
      const dir = path.join(userData, 'plugin-data', id)
      mkdirSync(dir, { recursive: true })
      return dir
    },
    settings: (id) => valuesIn(config.plugins().settings, id),
    spawn: spawnPlugin,
  })
  const sessions = createSessionStore({
    host, meta,
    folderTags: (cwd) => autoTagsFor(cwd, config.get().autoTags, { platform: process.platform, home: homedir() }),
    isVisible: () => !isAway() && BrowserWindow.getAllWindows().some((each) => each.isVisible() && !each.isMinimized()),
    isWatched: () => hasTray(config.get()),
  })
  const skillStore = await openSkillStore(path.join(userData, 'skills.json'))
  const manifests = packages.map(({ manifest }) => manifest)
  const skills = createSkills({ manifests, host, sessions: () => sessions.list(), home: homedir(), store: skillStore })
  const cli = createSkillsCli({ npxPath: () => config.get().npxPath, folder: path.join(userData, 'skills-tool') })
  const stager = createStager({ cli, folder: path.join(userData, 'skill-staging'), store: skillStore })
  // What is left of an earlier run is of no use any more.
  void stager.clear().catch((error) => console.error('Could not clear the fetched skills:', error))
  const changer = createChanger({ cli, folder: path.join(userData, 'skill-copies'), home: homedir(), trash: (folder) => shell.trashItem(folder) })
  const installer = createInstaller({ manifests, skills, cli, stager, changer, home: homedir() })
  const installs = createPackages({ manifests, host, skills, store: skillStore, settings: (platform) => valuesIn(config.plugins().settings, platform), folder: path.join(userData, 'package-staging'), home: homedir() })
  void installs.clear().catch((error) => console.error('Could not clear the opened packages:', error))
  const reveal = createReveal({ sessions, home: homedir(), show: (file) => shell.showItemInFolder(file) })
  sessions.onChange(() => send('sessions.changed'))
  sessions.onScan((platform, startedAt) => {
    // Invented sessions are not worth keeping, and stale ones were kept when they were fresh.
    history.record(sessions.list().filter(({ agent, platforms, stale }) => agent !== 'demo' && !stale && platforms[0] === platform), startedAt)
    send('plugins.changed')
  })
  host.onChange(() => send('plugins.changed'))

  const packageOf = (pluginId: string) => {
    const found = packages.find(({ manifest }) => manifest.contributes.some(({ id }) => id === pluginId))
    if (!found) throw new Error(`There is no plugin ${pluginId}`)
    return found.manifest.id
  }

  let applied: Promise<void> = Promise.resolve()
  /** Makes the running plugins match a change, whether it was made in PLUGINS or in the file. Only those that changed restart. */
  async function apply({ plugins: before }: ReadConfig, { plugins: after }: ReadConfig): Promise<void> {
    const missing = (from: string[], list: string[]) => new Set(from.filter((id) => !list.includes(id)))
    for (const id of missing(after.off, before.off)) await host.setEnabled(id, false)
    const restart = packages.filter(({ manifest }) => manifest.contributes.some(({ kind, id }) =>
      kind === 'platform' && JSON.stringify(valuesIn(before.settings, id)) !== JSON.stringify(valuesIn(after.settings, id))))
    for (const { manifest } of restart) await host.retry(manifest.id)
    for (const id of missing(before.off, after.off)) await host.setEnabled(id, true)
    // A plugin that is off shows its settings too.
    if (JSON.stringify(before) !== JSON.stringify(after)) send('plugins.changed')
  }
  config.onChange((before, after) => {
    if (JSON.stringify(before.config.autoTags) !== JSON.stringify(after.config.autoTags)) sessions.reread()
    applied = applied.then(() => apply(before, after)).catch((error) => console.error('Could not apply the plugin settings:', error))
  })

  const none = z.tuple([])
  const id = z.string().max(300)
  handle('sessions.list', none, () => sessions.list())
  handle('sessions.detail', z.tuple([id]), (key) => {
    onOpened(key)
    return reveal.readDetail(key)
  })
  handle('sessions.refresh', none, () => sessions.refresh())
  handle('sessions.setMeta', z.tuple([id, metaPatch]), (key, patch) => sessions.setMeta(key, patch))
  handle('sessions.setArchived', z.tuple([id, z.boolean()]), (key, archived) => sessions.setArchived(key, archived))
  handle('sessions.reveal', z.tuple([id, z.int().nonnegative().optional()]), (key, fileIndex) => reveal.reveal(key, fileIndex))
  handle('sessions.folderGone', z.tuple([id]), (key) => reveal.folderGone(key))
  handle('notes.get', none, () => ({ folder: metaFolder, counts: meta.counts() }))
  handle('notes.show', none, async () => {
    await mkdir(metaFolder, { recursive: true })
    const problem = await shell.openPath(metaFolder)
    if (problem) throw new Error(problem)
  })
  handle('notes.clear', z.tuple([id.optional()]), async (agent) => {
    try {
      await meta.clear(agent)
    } finally {
      sessions.reread()
      // Notes of sessions that aren't listed went too.
      send('sessions.changed')
    }
  })
  handle('history.get', none, () => {
    const all = [history.sessions(), sessions.list(), pluginList(host.status(), sessions.info, refused).plugins] as const
    return { began: history.began, folder: historyFolder, sessions: goneFromDisk(...all), unchecked: uncheckedCount(...all) }
  })
  handle('history.clear', none, async () => {
    await history.clear()
    send('sessions.changed')
  })
  handle('skills.program', none, () => cli.find())
  const ids = z.array(z.string().max(100)).max(500)
  const searchUrl = app.isPackaged ? undefined : process.env.OPERATOR_SKILLS_SEARCH_URL
  handle('skills.search', z.tuple([z.string().max(200)]), (words) => searchSkills(words, { fetch: (url, init) => net.fetch(url, init), url: searchUrl }))
  handle('skills.installable', none, () => installer.agents())
  handle('skills.open', z.tuple([z.string().max(1000), z.uuid()]), (source, stagedId) => installer.open(source, stagedId))
  handle('skills.openDetail', z.tuple([id, id]), (stagedId, skillId) => installer.detail(stagedId, skillId))
  handle('skills.markOpenReviewed', z.tuple([id, id]), (stagedId, skillId) => installer.markReviewed(stagedId, skillId))
  handle('skills.close', z.tuple([id]), (stagedId) => installer.close(stagedId))
  handle('skills.plan', z.tuple([id, ids, id]), (stagedId, agents, placeId) => installer.plan(stagedId, agents, placeId))
  handle('skills.command', z.tuple([id, ids, ids, id]), (stagedId, skillIds, agents, placeId) => installer.command(stagedId, skillIds, agents, placeId))
  handle('skills.install', z.tuple([id, ids, ids, id]), (stagedId, skillIds, agents, placeId) => installer.install(stagedId, skillIds, agents, placeId))
  handle('skills.origin', z.tuple([id]), (key) => installer.origin(key))
  handle('skills.checkUpdate', z.tuple([id]), (key) => installer.check(key))
  handle('skills.update', z.tuple([id, id]), (key, stagedId) => installer.update(key, stagedId))
  handle('skills.remove', z.tuple([id]), (key) => installer.remove(key))
  handle('skills.list', none, () => skills.list())
  handle('skills.detail', z.tuple([id]), (key) => skills.detail(key))
  handle('skills.markReviewed', z.tuple([id, z.string().max(100)]), (key, hash) => skills.markReviewed(key, hash))
  handle('skills.addProject', none, async () => {
    const win = window()
    if (!win) return
    const { canceled, filePaths } = await dialog.showOpenDialog(win, { properties: ['openDirectory'] })
    if (!canceled) await skills.addProject(filePaths[0])
  })
  handle('skills.removeProject', z.tuple([id]), (placeId) => skills.removeProject(placeId))
  const packageKey = z.string().max(6000)
  const packagePlan = z.discriminatedUnion('do', [
    z.object({ do: z.literal('install'), id, name: z.string().max(200), placeId: id }),
    z.object({ do: z.literal('update'), key: packageKey }),
    z.object({ do: z.literal('remove'), key: packageKey, deleteData: z.boolean() }),
  ])
  handle('packages.agents', none, () => installs.agents())
  handle('packages.program', z.tuple([id]), (agent) => installs.program(agent))
  handle('packages.open', z.tuple([id, z.string().max(1000), z.uuid()]), (agent, source, openId) => installs.open(agent, source, openId))
  handle('packages.stage', z.tuple([id, z.string().max(200)]), (openId, name) => installs.stage(openId, name))
  handle('packages.markReviewed', z.tuple([id, z.string().max(200)]), (openId, name) => installs.markReviewed(openId, name))
  handle('packages.close', z.tuple([z.uuid()]), (openId) => installs.close(openId))
  handle('packages.plan', z.tuple([packagePlan]), (change) => installs.plan(change))
  handle('packages.change', z.tuple([packagePlan]), (change) => installs.change(change))
  handle('packages.list', none, () => installs.list())
  handle('packages.check', z.tuple([packageKey, z.uuid()]), (key, openId) => installs.check(key, openId))
  handle('plugins.list', none, () => pluginList(host.status(), sessions.info, refused))
  handle('plugins.others', none, async () => otherAgents(
    parseSupport(JSON.parse(await readFile(path.join(BUNDLED, 'support.json'), 'utf8'))), packages.map(({ manifest }) => manifest), homedir()))
  handle('plugins.setEnabled', z.tuple([id, z.boolean()]), async (pluginId, on) => {
    packageOf(pluginId)
    await config.setEnabled(pluginId, on)
    await applied
  })
  handle('plugins.document', z.tuple([id]), (packageId) => {
    const found = packages.find(({ manifest }) => manifest.id === packageId)
    if (!found) throw new Error(`There is no package ${packageId}`)
    return pluginDocument(found.dir)
  })
  handle('plugins.retry', z.tuple([id]), (packageId) => host.retry(packageId))
  handle('plugins.saveSettings', z.tuple([id, z.record(id, z.union([z.string().max(1000), z.boolean()]))]), async (platformId, values) => {
    checkValues(fieldsOf(platformId), values)
    await config.setValues(platformId, values)
    await applied
  })
  handle('plugins.chooseFolder', z.tuple([id, id]), async (platformId, key) => {
    const win = window()
    if (!win || fieldsOf(platformId).find((field) => field.key === key)?.type !== 'folder') throw new Error('That is not a folder setting')
    const { canceled, filePaths } = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'showHiddenFiles'] })
    if (canceled) return
    await config.setValues(platformId, { [key]: filePaths[0] })
    await applied
  })

  // Give each plugin a moment to finish, so quitting leaves no process behind, and save the last words of a note.
  let stopped = false
  app.on('will-quit', (event) => {
    if (stopped) return
    event.preventDefault()
    sessions.stop()
    void Promise.allSettled([host.stop(), history.close(), meta.settled()]).then(() => {
      stopped = true
      // Electron ignores a quit asked for while it is still handling this one.
      setImmediate(() => app.quit())
    })
  })
  app.on('browser-window-created', (_event, created) => {
    created.on('restore', () => void sessions.refresh())
    created.on('show', () => void sessions.refresh())
  })
  return {
    agents: packages.flatMap(({ manifest }) => manifest.contributes.flatMap((item) => (item.kind === 'agent' ? [{ id: item.id, name: item.name }] : []))),
    sessions,
    start() {
      host.start()
      sessions.start()
    },
  }
}
