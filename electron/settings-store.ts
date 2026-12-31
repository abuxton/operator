import { parseSettings, type Settings, type SettingsPatch } from '../core/settings'
import { openJsonStore } from './json-store'

export interface SettingsStore {
  get(): Settings
  set(patch: SettingsPatch): Promise<Settings>
}

export async function openSettings(file: string): Promise<SettingsStore> {
  const store = await openJsonStore(file, parseSettings)
  return { get: store.get, set: (patch) => store.update((current) => ({ ...current, ...patch })) }
}
