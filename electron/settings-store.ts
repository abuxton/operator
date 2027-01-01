import { parseState, type Settings, type SettingsPatch, type State } from '../core/settings'
import type { ConfigStore } from './config-store'
import { openJsonStore } from './json-store'

/** What the person chose, from config.json, together with what the app remembers, from state.json. */
export interface SettingsStore {
  get(): Settings
  /** Changes what the person chose. */
  set(patch: SettingsPatch): Promise<void>
  /** Changes what the app remembers. */
  remember(patch: Partial<State>): Promise<void>
}

export async function openSettings(config: Pick<ConfigStore, 'get' | 'set'>, stateFile: string): Promise<SettingsStore> {
  const state = await openJsonStore(stateFile, parseState)
  return {
    get: () => ({ ...config.get(), ...state.get() }),
    set: config.set,
    remember: async (patch) => { await state.update((current) => ({ ...current, ...patch })) },
  }
}
