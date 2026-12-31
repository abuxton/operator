import { expect, it } from 'vitest'
import { configDir } from './config-path'

const mac = { platform: 'darwin' as const, env: {}, home: '/Users/me', userData: '/Users/me/data', isolated: false }
const windows = { platform: 'win32' as const, env: { APPDATA: 'C:\\Roaming' }, home: 'C:\\me', userData: 'C:\\data', isolated: false }

it.each([
  ['macOS', mac, '/Users/me/.config/operator'],
  ['Linux', { ...mac, platform: 'linux' as const, home: '/home/me' }, '/home/me/.config/operator'],
  ['XDG_CONFIG_HOME', { ...mac, env: { XDG_CONFIG_HOME: '/dots' } }, '/dots/operator'],
  ['a relative XDG_CONFIG_HOME', { ...mac, env: { XDG_CONFIG_HOME: 'dots' } }, '/Users/me/.config/operator'],
  ['Windows', windows, 'C:\\Roaming\\Operator'],
  ['Windows without APPDATA', { ...windows, env: {} }, 'C:\\me\\AppData\\Roaming\\Operator'],
  ['a data folder of its own', { ...mac, env: { XDG_CONFIG_HOME: '/dots' }, isolated: true }, '/Users/me/data/config'],
  ['OPERATOR_CONFIG_DIR', { ...mac, env: { OPERATOR_CONFIG_DIR: '/mine' }, isolated: true }, '/mine'],
  ['an empty OPERATOR_CONFIG_DIR', { ...mac, env: { OPERATOR_CONFIG_DIR: '' } }, '/Users/me/.config/operator'],
])('%s', (_name, where, expected) => expect(configDir(where)).toBe(expected))
