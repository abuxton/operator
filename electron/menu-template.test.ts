import type { MenuItemConstructorOptions } from 'electron'
import { expect, it, vi } from 'vitest'
import { KEYS } from '../core/keys'
import { SCREEN_IDS, SETTINGS_SECTIONS } from '../core/menu'
import { menuTemplate, type MenuActions } from './menu-template'

const make = (given: Partial<Parameters<typeof menuTemplate>[0]> = {}) => {
  const actions = {
    run: vi.fn<MenuActions['run']>(), show: vi.fn<MenuActions['show']>(), checkForUpdates: vi.fn<MenuActions['checkForUpdates']>(),
    openConfig: vi.fn<MenuActions['openConfig']>(), openNotices: vi.fn<MenuActions['openNotices']>(),
    openLink: vi.fn<MenuActions['openLink']>(), allScreens: vi.fn<MenuActions['allScreens']>(),
  }
  const template = menuTemplate({ mac: true, packaged: true, agents: [{ id: 'acme', name: 'Acme & Co' }], ...given }, actions)
  const flat = (items: MenuItemConstructorOptions[]): MenuItemConstructorOptions[] =>
    items.flatMap((item) => [item, ...(Array.isArray(item.submenu) ? flat(item.submenu) : [])])
  const all = flat(template)
  const choose = (label: string) => (all.find((item) => item.label === label)!.click as unknown as () => void)()
  return { all, actions, choose }
}

it('has every screen, and every section of Settings', () => {
  const { all, actions } = make()
  for (const screen of SCREEN_IDS) expect(all.find(({ id }) => id === screen)).toBeTruthy()
  for (const { click } of all) (click as unknown as ((item: object) => void) | undefined)?.({ checked: true })
  for (const section of Object.keys(SETTINGS_SECTIONS)) expect(actions.run).toHaveBeenCalledWith({ to: 'screen', screen: 'settings', section })
})

it('opens the help, its parts and an agent\'s page', () => {
  const { actions, choose } = make()
  choose('What the Rain Means')
  expect(actions.run).toHaveBeenLastCalledWith({ to: 'help', part: 'marks' })
  choose('Acme && Co')
  expect(actions.run).toHaveBeenLastCalledWith({ to: 'screen', screen: 'plugins', section: 'acme' })
})

it('uses only shortcuts that are in the list of keys, and never a letter alone', () => {
  const known = Object.values(KEYS).flatMap(({ keys }) => keys).map((key) => key.replace('Mod', 'CmdOrCtrl'))
  const used = make().all.flatMap(({ accelerator }) => (accelerator ? [String(accelerator)] : []))
  // Cmd with 1 to 6 is one entry there.
  expect(used.filter((key) => !/^CmdOrCtrl\+[1-6]$/.test(key)).every((key) => known.includes(key))).toBe(true)
  expect(used.every((key) => key.includes('+'))).toBe(true)
  expect(new Set(used).size).toBe(used.length)
})

it('has the developer\'s items only in a clone, and the menu bar only on a Mac', () => {
  const has = (given: Parameters<typeof make>[0], test: (item: MenuItemConstructorOptions) => boolean) => make(given).all.some(test)
  expect(has({}, ({ role }) => role === 'toggleDevTools')).toBe(false)
  expect(has({ packaged: false }, ({ role }) => role === 'toggleDevTools')).toBe(true)
  expect(has({}, ({ label }) => label === 'Menu bar')).toBe(true)
  expect(has({ mac: false }, ({ label, role }) => label === 'Menu bar' || role === 'services')).toBe(false)
})
