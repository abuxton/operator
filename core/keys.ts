// Every key that Operator answers to. The window, the help panel and docs/keyboard.md all read this list.
// After a change, run `npm run docs:keys`.

export type KeyPlace = 'rain' | 'sessions' | 'tokens' | 'activity' | 'skills' | 'plugins' | 'settings' | 'wall'

interface Key {
  /** As `KeyboardEvent.key` names them. `Mod` is Cmd on macOS and Ctrl elsewhere. */
  keys: string[]
  /** `keys` are the first and the last of a row. */
  range?: boolean
  words: string
  /** The screens it works on. Left out, it works on all of them. */
  on?: KeyPlace[]
  /** It types a character, so the setting `singleKeys` can switch it off. */
  single?: boolean
  /** The application's menu answers it, and not the window. */
  menu?: boolean
  /** It works only once the focus is in that part of the screen, which answers it itself. */
  inside?: boolean
}

const RAINS: KeyPlace[] = ['rain', 'wall']
const SCREENS: KeyPlace[] = ['rain', 'sessions', 'tokens', 'activity', 'skills', 'plugins', 'settings']

/** Those where the arrows go from one control to the next. */
const LISTS: KeyPlace[] = SCREENS.filter((screen) => screen !== 'rain')

const keys = <K extends string>(list: Record<K, Key>): Record<K, Key> => list
export const KEYS = keys({
  help: { keys: ['?', 'h'], single: true, words: 'Open or close this help' },
  back: { keys: ['Escape'], words: 'Close the help, or go back a step' },
  screens: { keys: ['1', '7'], range: true, single: true, on: SCREENS, words: 'Open a screen, in the order of the sidebar' },
  screensAlways: { keys: ['Mod+1', '7'], range: true, on: SCREENS, words: 'The same, even while you type' },
  toSettings: { keys: ['Mod+,'], menu: true, on: SCREENS, words: 'Open Settings' },
  refresh: { keys: ['Mod+R'], menu: true, on: SCREENS, words: 'Read the sessions again' },
  window: { keys: ['Mod+0'], menu: true, on: SCREENS, words: 'Bring back Operator’s window' },
  sessions: { keys: ['ArrowLeft', 'ArrowRight'], on: RAINS, words: 'Go from session to session. In full-page rain, any arrow shows them' },
  columns: { keys: ['ArrowUp', 'ArrowDown'], on: RAINS, words: 'In Downpour, go through the columns of a session. In Monitors, go to the session above or below, and from the last row to the buttons for its parts' },
  open: { keys: ['Enter'], on: RAINS, words: 'In full-page rain, show the sessions. In Downpour, show the block layout. In Monitors, open the session' },
  rabbit: { keys: ['r'], single: true, on: RAINS, words: 'Jump to the next white rabbit, a session that waits for you' },
  layout: { keys: ['m'], single: true, on: RAINS, words: 'Switch between Downpour and Monitors' },
  up: { keys: ['Escape'], inside: true, on: RAINS, words: 'Go back up, from Monitors to Downpour and from there to full-page rain. On a wall, once more closes it' },
  move: { keys: ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], inside: true, on: LISTS, words: 'Go to the nearest button, field or row that way. Left at the edge goes to the sidebar' },
  use: { keys: ['Enter'], inside: true, on: LISTS, words: 'Open it, press it, or switch it on or off' },
  letGo: { keys: ['Escape'], inside: true, on: LISTS, words: 'Let go of the arrows, so that they scroll. A mouse click does too. Tab, or opening a screen, takes them up again' },
  toControls: { keys: ['ArrowDown'], inside: true, on: ['rain'], words: 'From the top of this help, go to the controls' },
  controls: { keys: ['ArrowLeft', 'ArrowRight'], inside: true, on: ['rain'], words: 'In the controls, go from one to the next. Enter uses it' },
  days: { keys: ['ArrowUp', 'ArrowDown'], inside: true, on: ['activity'], words: 'In the calendar, go by day, and out of it above Monday and below Sunday' },
  weeks: { keys: ['ArrowLeft', 'ArrowRight'], inside: true, on: ['activity'], words: 'In the calendar, go by week' },
})
export type KeyId = keyof typeof KEYS

export interface KeyPress {
  key: string
  code: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  shiftKey: boolean
  isComposing?: boolean
}

/** What a press asks for. `number` is a screen's place from 1, and `by` a step of 1 or -1. */
export interface Pressed { id: KeyId; number?: number; by?: number }

export interface KeyOptions { mac: boolean; singleKeys: boolean }

const FIXED: Record<string, Pressed> = {
  Escape: { id: 'back' },
  ArrowLeft: { id: 'sessions', by: -1 }, ArrowRight: { id: 'sessions', by: 1 },
  ArrowUp: { id: 'columns', by: -1 }, ArrowDown: { id: 'columns', by: 1 },
}
const SINGLE: KeyId[] = ['help', 'rabbit', 'layout']
const LAST_SCREEN = Number(KEYS.screens.keys[1])

/** Null for a press that Operator leaves alone: one that means nothing here, or is a shortcut of the system. */
export function pressOf(press: KeyPress, { mac, singleKeys }: KeyOptions): Pressed | null {
  const { key, code, ctrlKey, metaKey, altKey, shiftKey, isComposing } = press
  if (isComposing || altKey) return null
  // By its place too, because some layouts need Shift to type a digit.
  const number = Number(/^[1-9]$/.test(key) ? key : !shiftKey && /^Digit([1-9])$/.exec(code)?.[1])
  const screen = number >= 1 && number <= LAST_SCREEN ? number : undefined

  if (ctrlKey || metaKey) {
    return screen && !shiftKey && metaKey === mac && ctrlKey === !mac ? { id: 'screensAlways', number: screen } : null
  }
  if (Object.hasOwn(FIXED, key)) return shiftKey ? null : FIXED[key]
  if (!singleKeys) return null
  if (screen) return { id: 'screens', number: screen }
  // A layout without Latin letters, such as Cyrillic, goes by where the key is.
  const typed = /^\p{L}$/u.test(key) && !/^\p{Script=Latin}$/u.test(key) ? /^Key([A-Z])$/.exec(code)?.[1] ?? key : key
  const id = SINGLE.find((each) => KEYS[each].keys.includes(typed.toLowerCase()))
  return id ? { id } : null
}

/** The keys to explain on a screen: its own, and those that work everywhere it can go. */
export function keysFor(place: KeyPlace): { everywhere: KeyId[]; here: KeyId[] } {
  const ids = (Object.keys(KEYS) as KeyId[]).filter((id) => !KEYS[id].on || KEYS[id].on!.includes(place))
  const common = (id: KeyId) => !KEYS[id].on || KEYS[id].on === SCREENS
  return { everywhere: ids.filter(common), here: ids.filter((id) => !common(id)) }
}

const CAPS: Record<string, string> = {
  Escape: 'Esc', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓',
}

/** What is printed on a key. */
export const capOf = (key: string, mac: boolean): string => CAPS[key] ?? key.replace('Mod+', mac ? '⌘' : 'Ctrl+')

/** The key as Electron's menus write it. */
export const acceleratorOf = (id: KeyId): string => KEYS[id].keys[0].replace('Mod', 'CmdOrCtrl')

/** docs/keyboard.md. */
export function keysDocs(): string {
  const caps = ({ keys: list, range }: Key) => {
    return list.map((key) => `\`${capOf(key, true)}\``).join(range ? ' to ' : ' or ')
  }
  const table = (ids: KeyId[]) => ['| Key | What it does |', '|---|---|', ...ids.map((id) => `| ${caps(KEYS[id])} | ${KEYS[id].words} |`)].join('\n')
  const single = (Object.keys(KEYS) as KeyId[]).filter((id) => KEYS[id].single).map((id) => caps(KEYS[id]))
  return `<!-- Written by \`npm run docs:keys\` from core/keys.ts. Don't edit it here. -->

# Keyboard

Press \`?\` or \`h\` in Operator for the keys of the screen you are on. HELP in the sidebar opens the same panel.

## Everywhere

${table(keysFor('tokens').everywhere)}

On Windows and Linux, \`⌘\` is Ctrl.

## RAIN, and the walls on other screens

A wall has \`?\`, \`h\`, \`Esc\` and all of these but the controls, and doesn't open other screens.

${table(keysFor('rain').here)}

## Every other screen

${table(keysFor('tokens').here)}

In a field, the arrows work as they do anywhere. If an arrow key brought you there, up and down also leave a field of one line, a slider or a list, and Enter opens a list. In a longer text they leave from its start or its end.

## ACTIVITY

${table(keysFor('activity').here.filter((id) => !keysFor('tokens').here.includes(id)))}

These work once the calendar has the focus.

## Single keys

These are ${single.join(', ')}. They do nothing while you type in a field or hold Cmd, Ctrl or Alt. If they get in the way of a screen reader or of speaking to your computer, switch off Single keys under SETTINGS, Keyboard. HELP in the sidebar, the arrow keys and \`⌘\` with a digit go on working.
`
}
