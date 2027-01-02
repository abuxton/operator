import type { RainLayout, RainView } from './rain-layout'

/** The screens in sidebar order, as the system's menus call them. `src/shell/screens.ts` has the rest about them. */
export const SCREEN_NAMES = {
  rain: 'Rain', sessions: 'Sessions', tokens: 'Tokens', activity: 'Activity', skills: 'Skills', plugins: 'Plugins', settings: 'Settings',
} as const
export type ScreenId = keyof typeof SCREEN_NAMES
export const SCREEN_IDS = Object.keys(SCREEN_NAMES) as ScreenId[]

/** The sections of SETTINGS by element id, in their order on the screen. */
export const SETTINGS_SECTIONS = {
  accessibility: 'Accessibility',
  colours: 'Colours', 'your-own': 'Your own colours', agents: 'Agents', effects: 'Effects', sound: 'Sound', home: 'Home screen', display: 'Display',
  'menu-bar': 'Menu bar', keyboard: 'Keyboard', 'folder-tags': 'Tags by folder', 'kept-notes': 'Your notes and tags',
  'kept-numbers': 'Daily numbers', programs: 'Programs', 'config-file': 'Config file', about: 'About',
} as const
export type SettingsSection = keyof typeof SETTINGS_SECTIONS

/** The sections there are on this system. Only macOS has a menu bar with room for Operator. */
export const settingsSections = (mac: boolean): [SettingsSection, string][] =>
  (Object.entries(SETTINGS_SECTIONS) as [SettingsSection, string][]).filter(([id]) => mac || id !== 'menu-bar')

/** A part of the help panel, by element id. */
export type HelpPart = 'keys' | 'marks'

/** What the main window shows, for the ticks in the View menu. */
export interface View { screen: ScreenId; layout: RainView }

/** What a menu asks of the main window. */
export type MenuCommand =
  /** `section` is a section of SETTINGS, or an agent for its page in PLUGINS. */
  | { to: 'screen'; screen: ScreenId; section?: string }
  | { to: 'session'; key: string }
  | { to: 'help'; part?: HelpPart }
  | { to: 'layout'; layout: RainLayout }
  | { to: 'refresh' }
