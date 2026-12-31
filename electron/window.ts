// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { BrowserWindow, shell } from 'electron'
import type { Settings } from '../core/settings'
import { contentSecurityPolicy, isAllowedExternal, isAllowedNavigation } from './security'

const devServerUrl = process.env.VITE_DEV_SERVER_URL
const page = path.join(import.meta.dirname, '../dist/index.html')
const appUrl = devServerUrl ?? pathToFileURL(page).href

const SHOW_ANYWAY_MS = 4000

/** Opens the one Operator window. Settings are read at each load, so a reload keeps the current ones. */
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
    webPreferences: {
      preload: path.join(import.meta.dirname, 'preload.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      zoomFactor: settings().scale,
    },
  })
  const { webContents } = win

  // The page asks to be shown once it has drawn something ('window.ready'), because Electron's own signal,
  // ready-to-show, comes while it is still empty. This is for a page that can't.
  const giveUp = setTimeout(() => { if (!win.isVisible()) win.show() }, SHOW_ANYWAY_MS)
  win.once('closed', () => clearTimeout(giveUp))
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

  void win.loadURL(appUrl)
  if (devServerUrl && process.env.OPERATOR_DEVTOOLS === '1') webContents.openDevTools()
  return win
}
