import type { MenuItemConstructorOptions } from 'electron'
import { acceleratorOf } from '../core/keys'
import { SCREEN_IDS, SCREEN_NAMES, settingsSections, type MenuCommand } from '../core/menu'
import { RAIN_LAYOUTS } from '../core/rain-layout'

const REPOSITORY = 'https://github.com/abuxton/operator'
const SEPARATOR: MenuItemConstructorOptions = { type: 'separator' }
/** The item that says whether every screen has rain. */
export const ALL_SCREENS = 'all-screens'

interface Agent { id: string; name: string }

export interface MenuActions {
  /** Shows the main window, opening it if it was closed, and has it do this. */
  run(command: MenuCommand): void
  show(): void
  checkForUpdates(): void
  openConfig(): void
  openNotices(): void
  openLink(url: string): void
  allScreens(on: boolean): void
}

/** In a menu, a single & marks a letter and isn't shown. */
export const asLabel = (text: string): string => text.replaceAll('&', '&&')

/** The application's own menus. Off macOS nothing shows them, but their shortcuts work. */
export function menuTemplate({ mac, packaged, agents }: { mac: boolean; packaged: boolean; agents: Agent[] }, act: MenuActions): MenuItemConstructorOptions[] {
  const settings = (section?: string) => () => act.run({ to: 'screen', screen: 'settings', section })
  return [
    {
      // macOS puts the app's name here, whatever this says.
      label: 'Operator',
      submenu: [
        { label: 'About Operator', click: settings('about') },
        { label: 'Check for Updates…', click: act.checkForUpdates },
        SEPARATOR,
        { label: 'Settings…', accelerator: acceleratorOf('toSettings'), click: settings() },
        { label: 'Settings For', submenu: settingsSections(mac).filter(([id]) => id !== 'about').map(([id, label]) => ({ label, click: settings(id) })) },
        { label: 'Open Config File', click: act.openConfig },
        SEPARATOR,
        ...(mac ? [{ role: 'services' as const }, SEPARATOR, { role: 'hide' as const }, { role: 'hideOthers' as const }, { role: 'unhide' as const }, SEPARATOR] : []),
        { role: 'quit' },
      ],
    },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        ...SCREEN_IDS.map((screen, index): MenuItemConstructorOptions => ({
          id: screen, type: 'checkbox', label: SCREEN_NAMES[screen], accelerator: `CmdOrCtrl+${index + 1}`, click: () => act.run({ to: 'screen', screen }),
        })),
        SEPARATOR,
        ...RAIN_LAYOUTS.map((layout): MenuItemConstructorOptions => ({
          id: layout, type: 'checkbox', label: layout === 'downpour' ? 'Downpour' : 'Monitors', click: () => act.run({ to: 'layout', layout }),
        })),
        { id: ALL_SCREENS, label: 'Rain on All Screens', type: 'checkbox', click: ({ checked }) => act.allScreens(checked) },
        SEPARATOR,
        { label: 'Refresh Sessions', accelerator: acceleratorOf('refresh'), click: () => act.run({ to: 'refresh' }) },
        // No zoom items: they would disagree with the UI scale in Settings.
        { role: 'togglefullscreen' },
        ...(packaged ? [] : [SEPARATOR, { role: 'reload' as const, accelerator: 'Shift+CmdOrCtrl+R' }, { role: 'toggleDevTools' as const }]),
      ],
    },
    {
      role: 'window',
      submenu: [
        { role: 'minimize' },
        ...(mac ? [{ role: 'zoom' as const }] : []),
        { role: 'close' },
        SEPARATOR,
        { label: 'Operator', accelerator: acceleratorOf('window'), click: act.show },
        ...(mac ? [SEPARATOR, { role: 'front' as const }] : []),
      ],
    },
    {
      role: 'help',
      submenu: [
        { label: 'Operator Help', click: () => act.run({ to: 'help' }) },
        { label: 'What the Rain Means', click: () => act.run({ to: 'help', part: 'marks' }) },
        { label: 'Keyboard Shortcuts', click: () => act.run({ to: 'help', part: 'keys' }) },
        ...(agents.length ? [{
          label: 'Your Agents',
          submenu: agents.map(({ id, name }) => ({ label: asLabel(name), click: () => act.run({ to: 'screen', screen: 'plugins', section: id }) })),
        }] : []),
        SEPARATOR,
        { label: 'Operator on GitHub', click: () => act.openLink(REPOSITORY) },
        { label: 'Report a Problem', click: () => act.openLink(`${REPOSITORY}/issues`) },
        { label: 'Licences', click: act.openNotices },
      ],
    },
  ]
}
