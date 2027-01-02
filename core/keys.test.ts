import { describe, expect, it } from 'vitest'
import { acceleratorOf, capOf, KEYS, keysDocs, keysFor, pressOf, type KeyPress } from './keys'

const press = (key: string, rest: Partial<KeyPress> = {}): KeyPress =>
  ({ key, code: '', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...rest })
const mac = { mac: true, singleKeys: true }
const other = { mac: false, singleKeys: true }

describe('pressOf', () => {
  it('knows the single keys, in either case', () => {
    expect(pressOf(press('?', { shiftKey: true, code: 'Slash' }), mac)).toEqual({ id: 'help' })
    expect(pressOf(press('h'), mac)).toEqual({ id: 'help' })
    expect(pressOf(press('H'), mac)).toEqual({ id: 'help' })
    expect(pressOf(press('r'), mac)).toEqual({ id: 'rabbit' })
    expect(pressOf(press('m'), mac)).toEqual({ id: 'layout' })
    expect(pressOf(press('x'), mac)).toBeNull()
  })

  it('opens screens with a digit, wherever the layout puts it', () => {
    expect(pressOf(press('2', { code: 'Digit2' }), mac)).toEqual({ id: 'screens', number: 2 })
    expect(pressOf(press('&', { code: 'Digit1' }), mac)).toEqual({ id: 'screens', number: 1 })
    expect(pressOf(press('4', { code: 'Numpad4' }), mac)).toEqual({ id: 'screens', number: 4 })
    // Shift and 1 types an exclamation mark.
    expect(pressOf(press('!', { code: 'Digit1', shiftKey: true }), mac)).toBeNull()
    expect(pressOf(press('0', { code: 'Digit0' }), mac)).toBeNull()
  })

  it('finds a letter by its place where the layout has no Latin letters', () => {
    expect(pressOf(press('р', { code: 'KeyH' }), mac)).toEqual({ id: 'help' })
    // On this layout the key at H types another letter.
    expect(pressOf(press('d', { code: 'KeyH' }), mac)).toBeNull()
  })

  it('leaves the system its shortcuts', () => {
    for (const held of ['metaKey', 'ctrlKey', 'altKey'] as const) {
      for (const key of ['h', 'm', 'r', '?', 'ArrowLeft', 'Escape']) expect(pressOf(press(key, { [held]: true }), mac), `${held} ${key}`).toBeNull()
    }
    expect(pressOf(press('ArrowLeft', { shiftKey: true }), mac)).toBeNull()
  })

  it('takes Cmd on macOS and Ctrl elsewhere for the screens', () => {
    expect(pressOf(press('3', { code: 'Digit3', metaKey: true }), mac)).toEqual({ id: 'screensAlways', number: 3 })
    expect(pressOf(press('3', { code: 'Digit3', ctrlKey: true }), mac)).toBeNull()
    expect(pressOf(press('3', { code: 'Digit3', ctrlKey: true }), other)).toEqual({ id: 'screensAlways', number: 3 })
    expect(pressOf(press('3', { code: 'Digit3', metaKey: true, shiftKey: true }), mac)).toBeNull()
  })

  it('keeps only the keys that type nothing when single keys are off', () => {
    const off = { mac: true, singleKeys: false }
    for (const key of ['?', 'h', 'r', 'm', '1']) expect(pressOf(press(key), off), key).toBeNull()
    expect(pressOf(press('ArrowLeft'), off)).toEqual({ id: 'sessions', by: -1 })
    expect(pressOf(press('ArrowDown'), off)).toEqual({ id: 'columns', by: 1 })
    expect(pressOf(press('1', { code: 'Digit1', metaKey: true }), off)).toEqual({ id: 'screensAlways', number: 1 })
  })

  it('ignores a key that is still composing a character', () => {
    expect(pressOf(press('h', { isComposing: true }), mac)).toBeNull()
  })
})

describe('the list', () => {
  it('gives no key two meanings', () => {
    const caps = Object.values(KEYS).filter(({ range, inside }) => !range && !inside).flatMap(({ keys }) => keys.map((key) => key.toLowerCase()))
    expect(new Set(caps).size).toBe(caps.length)
  })

  it('shows each screen its own keys, and walls only those that work there', () => {
    expect(keysFor('rain').here).toEqual(['sessions', 'columns', 'open', 'rabbit', 'layout', 'up', 'toControls', 'controls'])
    expect(keysFor('tokens').here).toEqual(['move', 'use', 'letGo'])
    expect(keysFor('activity').here).toEqual(['move', 'use', 'letGo', 'days', 'weeks'])
    expect(keysFor('tokens').everywhere).toEqual(['help', 'back', 'screens', 'screensAlways', 'toSettings', 'refresh', 'window'])
    expect(keysFor('wall')).toEqual({ everywhere: ['help', 'back'], here: ['sessions', 'columns', 'open', 'rabbit', 'layout', 'up'] })
  })

  it('writes Cmd as macOS does', () => {
    expect(capOf('Mod+1', true)).toBe('⌘1')
    expect(capOf('Mod+1', false)).toBe('Ctrl+1')
    expect(capOf('ArrowLeft', true)).toBe('←')
  })

  it('leaves the keys of the menu to the menu', () => {
    for (const key of [',', 'R', '0']) expect(pressOf(press(key, { metaKey: true }), mac), key).toBeNull()
    expect(acceleratorOf('toSettings')).toBe('CmdOrCtrl+,')
  })

  it('documents every key', () => {
    for (const { words } of Object.values(KEYS)) expect(keysDocs()).toContain(words)
  })
})
