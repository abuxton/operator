import path from 'node:path'
import { app, BrowserWindow, shell } from 'electron'
import { z } from 'zod'
import { settingsPatch } from '../core/settings'
import { handle } from './ipc'
import { installMenu } from './menu'
import { setUpPlugins } from './plugin-setup'
import { isAllowedExternal } from './security'
import { openSettings } from './settings-store'
import { createWindow } from './window'

app.setAppUserModelId('com.abuxton.operator')

let win: BrowserWindow | null = null
const none = z.tuple([])

async function start(): Promise<void> {
  await app.whenReady()
  const userData = app.getPath('userData')
  const settings = await openSettings(path.join(userData, 'settings.json'))
  const plugins = await setUpPlugins(userData, () => win)

  // The order decides each agent's shade, so a new agent goes last.
  const { agentOrder } = settings.get()
  const unseen = plugins.agents.filter((id) => !agentOrder.includes(id))
  if (unseen.length) {
    await settings.set({ agentOrder: [...agentOrder, ...unseen] })
      .catch((error) => console.error('Could not remember the new agents:', error))
  }

  handle('app.platform', none, () => process.platform)
  handle('app.version', none, () => app.getVersion())
  handle('app.openExternal', z.tuple([z.string()]), async (url) => {
    if (!isAllowedExternal(url)) throw new Error('Only https links can be opened')
    await shell.openExternal(url)
  })
  handle('window.minimize', none, () => win?.minimize())
  handle('window.maximize', none, () => (win?.isMaximized() ? win.unmaximize() : win?.maximize()))
  handle('window.close', none, () => win?.close())
  handle('window.ready', none, () => { if (win && !win.isVisible()) win.show() })
  handle('settings.get', none, () => settings.get())
  handle('settings.set', z.tuple([settingsPatch]), async (patch) => {
    const next = await settings.set(patch)
    win?.webContents.setZoomFactor(next.scale)
    win?.setBackgroundColor(next.background)
    return next
  })

  const open = () => {
    win = createWindow(settings.get)
    win.on('closed', () => { win = null })
  }
  installMenu()
  open()
  plugins.start()
  app.on('activate', () => { if (!win) open() })
}

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })

start().catch((error) => {
  console.error('Operator could not start:', error)
  app.exit(1)
})
