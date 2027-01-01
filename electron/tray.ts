import { app, Menu, nativeImage, Tray, type NativeImage } from 'electron'
import type { Config } from '../core/config'
import type { SessionStore } from './session-store'
import { ICON_SIZE, trayBitmap } from './tray-icon'
import { trayView, type TrayActions } from './tray-template'

/** Whether Operator has its icon in the menu bar. */
export const hasTray = ({ menuBarIcon }: Pick<Config, 'menuBarIcon'>): boolean => process.platform === 'darwin' && menuBarIcon

function draw(waiting: boolean): NativeImage {
  const image = nativeImage.createFromBitmap(trayBitmap(waiting, 1), { width: ICON_SIZE, height: ICON_SIZE, scaleFactor: 1 })
  image.addRepresentation({ scaleFactor: 2, width: ICON_SIZE * 2, height: ICON_SIZE * 2, buffer: trayBitmap(waiting, 2) })
  // macOS then draws it in black or white, as the menu bar needs.
  image.setTemplateImage(true)
  return image
}

/** Keeps the icon in the menu bar, and its menu, as the sessions and the settings are. */
export function setUpTray({ config, sessions, agents, actions }: {
  config(): Pick<Config, 'menuBarIcon' | 'menuBarNames'>
  sessions: Pick<SessionStore, 'list' | 'onChange'>
  agents: { id: string; name: string }[]
  actions: TrayActions
}): { update(): void } {
  const names = new Map(agents.map(({ id, name }) => [id, name]))
  const act: TrayActions = {
    ...actions,
    // Another app is in front while the person uses this menu.
    run(command) { app.focus({ steal: true }); actions.run(command) },
    show() { app.focus({ steal: true }); actions.show() },
  }
  let tray: Tray | undefined
  let shown = ''
  /** An open menu isn't replaced under the pointer. */
  let isOpen = false

  function update(): void {
    if (!hasTray(config())) {
      tray?.destroy()
      tray = undefined
      shown = ''
      isOpen = false
      return
    }
    if (isOpen) return
    const view = trayView({ sessions: sessions.list(), agents: names, names: config().menuBarNames }, act)
    // With the keys, because two sessions can read the same.
    const text = JSON.stringify([view, sessions.list().map(({ key }) => key)])
    if (text === shown) return
    shown = text
    const waiting = view.waiting > 0
    tray ??= new Tray(draw(waiting))
    tray.setImage(draw(waiting))
    tray.setTitle(view.waiting > 1 ? ` ${view.waiting}` : '', { fontType: 'monospacedDigit' })
    tray.setToolTip(view.tooltip)
    const menu = Menu.buildFromTemplate(view.menu)
    menu.on('menu-will-show', () => { isOpen = true })
    menu.on('menu-will-close', () => {
      isOpen = false
      // After the click that closed it.
      setImmediate(update)
    })
    tray.setContextMenu(menu)
  }

  sessions.onChange(update)
  update()
  return { update }
}
