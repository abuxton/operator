import { app, screen, type BrowserWindow, type Display } from 'electron'
import { z } from 'zod'
import type { OperatorEvent, SessionLink } from '../core/api'
import { toGroups } from '../core/workload'
import { handle } from './ipc'
import type { SessionStore } from './session-store'
import type { SettingsStore } from './settings-store'
import { createWallManager, type ScreenInfo } from './walls'
import { createWallWindow } from './window'

/** For trying walls, and testing them, with one screen: a wall opens as a small window on it. */
const EXTRA: ScreenInfo[] = process.env.OPERATOR_EXTRA_SCREEN === '1'
  ? [{ id: 'extra', bounds: { x: 40, y: 40, width: 900, height: 600 } }] : []

const toScreen = ({ id, workArea }: Display): ScreenInfo => ({ id: String(id), bounds: workArea })

/** Connects the walls to Electron's screens and windows, and answers the windows' questions about them and the start-up. */
export function setUpWalls({ settings, sessions, window, send }: {
  settings: SettingsStore
  sessions: SessionStore
  window(): BrowserWindow | null
  send(event: OperatorEvent): void
}): { watch(main: BrowserWindow): void; settingsChanged(): void } {
  const windows = new Map<string, BrowserWindow>()
  let quitting = false
  app.on('before-quit', () => { quitting = true })

  const manager = createWallManager({
    screens: () => [...screen.getAllDisplays().map(toScreen), ...EXTRA],
    mainScreen() {
      const main = window()
      return main && !main.isDestroyed() ? toScreen(screen.getDisplayMatching(main.getBounds())).id : null
    },
    mainArea: () => window()?.getContentBounds() ?? { width: 1, height: 1 },
    sessions: () => toGroups(sessions.list(), Date.now(), { windowHours: settings.get().rainHours }),
    saved: () => settings.get().walls,
    save: (walls) => { settings.set({ walls }).catch((error) => console.error('Could not remember the screens in use:', error)) },
    openWindow(id, bounds, onClosed) {
      const wall = createWallWindow(id, bounds, settings.get)
      windows.set(id, wall)
      wall.once('closed', () => {
        windows.delete(id)
        // Quitting closes the walls too, but they should be back next time.
        if (!quitting) onClosed()
      })
      return { setBounds: (next) => wall.setBounds(next), close: () => wall.destroy() }
    },
    onChange: () => send('walls.changed'),
  })
  sessions.onChange(manager.sessionsChanged)
  for (const event of ['display-added', 'display-removed', 'display-metrics-changed'] as const) {
    screen.on(event as 'display-added', manager.screensChanged)
  }

  // The start-up plays once in each window that is open for it, and never again after one has ended it.
  const played = new Set<string>()
  let ended = false
  let link: SessionLink | null = null
  const none = z.tuple([])
  const id = z.string().max(300)
  handle('rain.startup', z.tuple([id]), (window) => {
    const play = !ended && !played.has(window)
    played.add(window)
    return play
  })
  handle('rain.endStartup', none, () => { ended = true })
  handle('walls.get', none, manager.state)
  handle('walls.setEnabled', z.tuple([z.boolean()]), manager.setEnabled)
  handle('walls.close', z.tuple([id]), manager.close)
  handle('walls.ready', z.tuple([id]), (wall) => windows.get(wall)?.showInactive())
  handle('walls.openSession', z.tuple([z.strictObject({ key: id, anchor: id.optional() })]), (to) => {
    const main = window()
    if (!main) return
    link = to
    if (main.isMinimized()) main.restore()
    main.show()
    main.focus()
    send('link.changed')
  })
  handle('walls.takeLink', none, () => {
    const to = link
    link = null
    return to
  })

  return {
    settingsChanged: manager.sessionsChanged,
    watch(main) {
      manager.start()
      main.on('move', manager.screensChanged)
      main.on('close', () => { if (!quitting) manager.stop() })
    },
  }
}
