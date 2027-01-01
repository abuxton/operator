import { app, Menu } from 'electron'
import type { Walls } from '../core/api'
import { SCREEN_IDS, type View } from '../core/menu'
import { RAIN_LAYOUTS } from '../core/rain-layout'
import { ALL_SCREENS, menuTemplate, type MenuActions } from './menu-template'

export interface AppMenu {
  /** Ticks what is on now, and greys out what can't be done. */
  update(): void
}

/** `now` is what the main window shows, which is nothing while it is closed, and which screens have rain. */
export function installMenu(agents: { id: string; name: string }[], now: () => Partial<View> & Walls, actions: MenuActions): AppMenu {
  const update = () => {
    const { screen, layout, screens, spare } = now()
    const tick = (id: string, on: boolean) => { menu.getMenuItemById(id)!.checked = on }
    for (const id of SCREEN_IDS) tick(id, id === screen)
    for (const id of RAIN_LAYOUTS) tick(id, screen === 'rain' && id === layout)
    tick(ALL_SCREENS, screens > 1 && !spare)
    menu.getMenuItemById(ALL_SCREENS)!.enabled = screens > 1
  }
  const menu = Menu.buildFromTemplate(menuTemplate({ mac: process.platform === 'darwin', packaged: app.isPackaged, agents }, {
    ...actions,
    run(command) {
      actions.run(command)
      // Electron ticks what was chosen, and takes the tick off what was on already.
      update()
    },
  }))
  update()
  Menu.setApplicationMenu(menu)
  return { update }
}
