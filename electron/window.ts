// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { BrowserWindow, shell, type Rectangle } from 'electron'
import type { Settings } from '../core/settings'
import { contentSecurityPolicy, isAllowedExternal, isAllowedNavigation } from './security'

const devServerUrl = process.env.VITE_DEV_SERVER_URL
const page = path.join(import.meta.dirname, '../dist/index.html')
const appUrl = devServerUrl ?? pathToFileURL(page).href

const SHOW_ANYWAY_MS = 4000

const webPreferences = (settings: Settings) => ({
  preload: path.join(import.meta.dirname, 'preload.mjs'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  zoomFactor: settings.scale,
})

/** Opens the main window. Settings are read at each load, so a reload keeps the current ones. */
export function createWindow(settings: () => Settings): BrowserWindow {
  const win = new BrowserWindow({
    title: 'Operator',
    width: 1200,
    height: 750,
    minWidth: 480,
    minHeight: 400,
    show: false,
    frame: false,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 11 },
    backgroundColor: settings().background,
    webPreferences: webPreferences(settings()),
  })
  // The page asks to be shown once it has drawn something ('window.ready'), because Electron's own signal,
  // ready-to-show, comes while it is still empty. This is for a page that can't.
  const giveUp = setTimeout(() => { if (!win.isVisible()) win.show() }, SHOW_ANYWAY_MS)
  win.once('closed', () => clearTimeout(giveUp))

  load(win, settings)
  if (devServerUrl && process.env.OPERATOR_DEVTOOLS === '1') win.webContents.openDevTools()
  return win
}

/**
 * Opens a wall: a window with nothing but rain, over all of one screen. It isn't in macOS's own full-screen mode,
 * which would move it to a space of its own.
 */
export function createWallWindow(id: string, bounds: Rectangle, settings: () => Settings): BrowserWindow {
  const win = new BrowserWindow({
    title: 'Operator wall',
    ...bounds,
    // Otherwise macOS keeps a window the size of its screen from covering it.
    enableLargerThanScreen: true,
    show: false,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    roundedCorners: false,
    backgroundColor: settings().background,
    webPreferences: webPreferences(settings()),
  })
  load(win, settings, `?wall=${id}`)
  return win
}

/** Loads the page, with the rules that every window has. */
function load(win: BrowserWindow, settings: () => Settings, query = ''): void {
  const { webContents } = win
  // Chromium remembers zoom by page, so set it again in case it remembered an older one.
  webContents.on('did-finish-load', () => webContents.setZoomFactor(settings().scale))

  webContents.session.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [contentSecurityPolicy(Boolean(devServerUrl))],
      },
    })
  })
  // Chromium's spell checker downloads dictionaries. Operator only uses the network when asked.
  webContents.session.setSpellCheckerLanguages([])
  webContents.session.setSpellCheckerEnabled(false)
  // Copying text after a click is all Operator needs: no camera, location, notifications or similar.
  webContents.session.setPermissionRequestHandler((_contents, permission, callback) => callback(permission === 'clipboard-sanitized-write'))

  webContents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigation(url, appUrl)) event.preventDefault()
  })
  webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternal(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })

  void win.loadURL(appUrl + query)
}
