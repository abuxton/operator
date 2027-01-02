import { stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { app, BrowserWindow, dialog, net, powerMonitor, shell } from 'electron'
import { z } from 'zod'
import type { OperatorEvent } from '../core/api'
import { SCREEN_IDS, type MenuCommand, type View } from '../core/menu'
import { RAIN_LAYOUTS } from '../core/rain-layout'
import { MAIN_SCREEN } from '../core/rain-walls'
import { expandHome, shortenHome } from '../core/auto-tags'
import { configPatch } from '../core/config'
import { watchAway } from './away'
import { buildOf, isFromBrew } from './build-info'
import { planUpdate, startUpdate, takeUpdateRun } from './clone-update'
import { configDir } from './config-path'
import { CONFIG_FILE, DEFAULTS_FILE, openConfig } from './config-store'
import { handle } from './ipc'
import { installMenu, type AppMenu } from './menu'
import { migrateSettings } from './migrate-settings'
import { findPlugins, setUpPlugins } from './plugin-setup'
import { isScreenLocked } from './screen-lock'
import { isAllowedExternal } from './security'
import { openSettings } from './settings-store'
import { createRabbitVisits } from './rabbit-visits'
import { setUpTray } from './tray'
import { createUpdates } from './updates'
import { setUpWalls } from './wall-setup'
import { createWindow } from './window'

app.setAppUserModelId('com.abuxton.operator')

/** Put in by the build: see vite.config.ts. */
declare const PACKAGED_BUILD: string

let win: BrowserWindow | null = null
/** Opens the main window, once Operator is ready to. */
let open: (() => void) | undefined
const none = z.tuple([])

/** Not every computer has an app for each kind of file. */
async function openFile(file: string): Promise<void> {
  if (await shell.openPath(file)) shell.showItemInFolder(file)
}

/** Windows that have begun to close. Nothing here stops one that has. */
const closing = new WeakSet<BrowserWindow>()

/**
 * A window that closes loses its page first. Showing it then can end the app, and sending it something throws.
 * Just before that, its page would still take a command, and then go with it.
 */
const isOpen = (window: BrowserWindow) => !window.isDestroyed() && !closing.has(window) && !window.webContents.isDestroyed()

/** Shows the main window, opening it if it was closed. A new one shows itself once it has drawn something. */
function front(): void {
  if (!win || !isOpen(win)) return open?.()
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

async function start(): Promise<void> {
  await app.whenReady()
  const userData = app.getPath('userData')
  const dir = configDir({
    platform: process.platform, env: process.env, home: homedir(), userData, isolated: app.commandLine.hasSwitch('user-data-dir'),
  })
  const stateFile = path.join(userData, 'state.json')
  const unmoved = await migrateSettings({ userData, config: path.join(dir, CONFIG_FILE), state: stateFile })
  const found = await findPlugins()
  const config = await openConfig(dir, { manifests: found.packages.map(({ manifest }) => manifest), unmoved })
  const settings = await openSettings(config, stateFile)
  const send = (event: OperatorEvent) => BrowserWindow.getAllWindows().filter(isOpen).forEach((each) => each.webContents.send(event))
  const plugins = await setUpPlugins(found, config, userData, () => win, send, () => isAway(), (key) => rabbit.opened(key))
  const isAway = watchAway({
    computer: powerMonitor, windows: app, isLocked: isScreenLocked,
    onChange() {
      send('away.changed')
      if (!isAway()) void plugins.sessions.refresh()
    },
  })

  // The order decides each agent's shade, so a new agent goes last.
  const { agentOrder } = settings.get()
  const unseen = plugins.agents.map(({ id }) => id).filter((id) => !agentOrder.includes(id))
  if (unseen.length) {
    await settings.remember({ agentOrder: [...agentOrder, ...unseen] })
      .catch((error) => console.error('Could not remember the new agents:', error))
  }

  handle('app.platform', none, () => process.platform)
  handle('app.version', none, () => app.getVersion())
  handle('app.openExternal', z.tuple([z.string()]), async (url) => {
    if (!isAllowedExternal(url)) throw new Error('Only https links can be opened')
    await shell.openExternal(url)
  })
  const openNotices = () => openFile(app.isPackaged
    ? path.join(process.resourcesPath, 'THIRD_PARTY_NOTICES.txt')
    : path.join(app.getAppPath(), 'THIRD_PARTY_NOTICES.md'))
  handle('app.openNotices', none, openNotices)
  let command: MenuCommand | null = null
  handle('app.takeCommand', none, () => {
    const taken = command
    command = null
    return taken
  })
  // A window that isn't open yet takes it once it has loaded.
  const run = (next: MenuCommand) => {
    command = next
    front()
    send('menu.chosen')
  }
  handle('window.minimize', none, () => win?.minimize())
  handle('window.maximize', none, () => (win?.isMaximized() ? win.unmaximize() : win?.maximize()))
  handle('window.close', none, () => win?.close())
  handle('window.ready', none, () => { if (win && !win.isVisible()) win.show() })
  handle('window.isAway', none, isAway)
  handle('settings.get', none, () => settings.get())
  handle('settings.set', z.tuple([configPatch]), async (patch) => {
    await settings.set(patch)
    return settings.get()
  })
  handle('config.status', none, () => ({ ...config.status(), file: path.join(dir, CONFIG_FILE) }))
  const openConfigFile = async (which: 'config' | 'defaults') => {
    if (which === 'config') await config.ensure()
    await openFile(path.join(dir, which === 'config' ? CONFIG_FILE : DEFAULTS_FILE))
  }
  handle('config.open', z.tuple([z.enum(['config', 'defaults'])]), openConfigFile)
  handle('config.reset', none, () => config.reset())
  handle('config.chooseFolder', none, async () => {
    if (!win) return null
    const { canceled, filePaths } = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'showHiddenFiles'] })
    return canceled ? null : shortenHome(filePaths[0], { platform: process.platform, home: homedir() })
  })
  handle('config.missingFolders', none, async () => {
    const folders = config.get().autoTags.map(({ folder }) => folder)
    // Only those that are surely gone. One that can't be read now is still there.
    const gone = await Promise.all(folders.map((folder) => stat(expandHome(folder, homedir()))
      .then((found) => !found.isDirectory(), (error: NodeJS.ErrnoException) => ['ENOENT', 'ENOTDIR'].includes(error.code ?? ''))))
    return folders.filter((_folder, index) => gone[index])
  })

  const updates = createUpdates({
    version: app.getVersion(),
    // The window tests answer in GitHub's place.
    url: app.isPackaged ? undefined : process.env.OPERATOR_RELEASE_URL,
    fetch: (url, init) => net.fetch(url, init),
    enabled: () => settings.get().checkForUpdates,
    onChange: () => send('updates.changed'),
  })
  // Not waited for here, so git can't hold up the window.
  const build = app.isPackaged ? PACKAGED_BUILD || undefined : buildOf(app.getAppPath())
  const ran = app.isPackaged ? undefined : takeUpdateRun(userData)
  const updateStatus = async () => ({ version: app.getVersion(), build: await build, clone: !app.isPackaged, brew: app.isPackaged && isFromBrew(), ran: await ran, ...updates.status() })
  handle('updates.status', none, updateStatus)
  handle('updates.check', none, async () => {
    await updates.check()
    return updateStatus()
  })
  let updating = false
  // The command is Operator's own. Nothing in it comes from the window or from GitHub's answer.
  handle('updates.updateClone', none, async () => {
    if (app.isPackaged) throw new Error('Only a clone can be updated like this')
    if (updating) return {}
    updating = true
    try {
      const job = await planUpdate(app.getAppPath(), process.env)
      if ('problem' in job) return job
      await startUpdate(job, app.getAppPath(), userData)
      // After the answer has reached the window.
      setImmediate(() => app.quit())
      return {}
    } finally {
      updating = false
    }
  })
  app.on('will-quit', updates.stop)

  // The real one needs the walls, which already tell it things.
  let menu: AppMenu = { update() {} }
  let view: Partial<View> = {}
  handle('window.showing', z.tuple([z.strictObject({ screen: z.enum(SCREEN_IDS).optional(), layout: z.enum(RAIN_LAYOUTS).optional() })]), (next) => {
    view = { ...view, ...next }
    menu.update()
  })
  const walls = setUpWalls({
    settings, sessions: plugins.sessions, window: () => win, front,
    send(event) {
      send(event)
      menu.update()
    },
  })
  // The window tests don't wait for it.
  const soon = !app.isPackaged && process.env.OPERATOR_RABBIT_SOON === '1' ? { firstMs: 0, lookMs: 500 } : {}
  const rabbit = createRabbitVisits({
    sessions: plugins.sessions.list, enabled: () => settings.get().surprises, isAway,
    isShown(key) {
      const { shares, open: screens } = walls.state()
      const on = shares[key] ?? MAIN_SCREEN
      if (on !== MAIN_SCREEN) return screens.includes(on)
      return Boolean(win && isOpen(win) && win.isVisible() && !win.isMinimized() && view.screen === 'rain')
    },
    onChange: () => send('rabbit.changed'),
    ...soon,
  })
  handle('rabbit.visit', none, rabbit.now)
  plugins.sessions.onChange(rabbit.changed)
  app.on('will-quit', rabbit.stop)
  config.onStatus(() => send('config.changed'))
  // Runs for a change made in Settings and for one made in the file.
  config.onChange((before, after) => {
    if (JSON.stringify(before.config) === JSON.stringify(after.config)) return
    for (const each of BrowserWindow.getAllWindows().filter(isOpen)) {
      each.webContents.setZoomFactor(after.config.scale)
      each.setBackgroundColor(after.config.background)
    }
    send('settings.changed')
    walls.settingsChanged()
    rabbit.changed()
    tray.update()
    if (before.config.checkForUpdates !== after.config.checkForUpdates) updates.settingChanged()
  })
  app.on('will-quit', config.close)

  open = () => {
    const opened = win = createWindow(settings.get)
    walls.watch(opened)
    opened.on('close', () => closing.add(opened))
    opened.on('closed', () => {
      // Another can have opened meanwhile.
      if (win !== opened) return
      win = null
      view = {}
      menu.update()
    })
  }
  const log = (what: string) => (error: unknown) => console.error(what, error)
  menu = installMenu(plugins.agents, () => ({ ...view, ...walls.state() }), {
    run,
    show: front,
    checkForUpdates() {
      run({ to: 'screen', screen: 'settings', section: 'about' })
      updates.check().catch(log('Could not look for updates:'))
    },
    openConfig: () => void openConfigFile('config').catch(log('Could not open the config file:')),
    openNotices: () => void openNotices().catch(log('Could not open the licences:')),
    openLink: (url) => void shell.openExternal(url).catch(log('Could not open the browser:')),
    allScreens(on) {
      front()
      walls.setEnabled(on)
    },
  })
  const tray = setUpTray({
    config: config.get, sessions: plugins.sessions, agents: plugins.agents,
    actions: { run, show: front, quit: () => app.quit() },
  })
  open()
  plugins.start()
  updates.start()
  rabbit.start()
  app.on('activate', () => { if (!win || !isOpen(win)) open?.() })
}

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })

// Two copies with one data folder would each write over the other's notes and settings.
if (app.requestSingleInstanceLock()) {
  app.on('second-instance', front)
  start().catch((error) => {
    console.error('Operator could not start:', error)
    app.exit(1)
  })
} else {
  console.error('Operator is already running. Its window is shown instead.')
  app.quit()
}
