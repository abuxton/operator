import { createContext, useContext } from 'react'
import type { Settings, SettingsPatch } from '../../core/settings'

export interface SettingsAccess {
  settings: Settings
  /** Saves a change. Rejects, leaving settings as they were, if it can't be saved. */
  update(patch: SettingsPatch): Promise<void>
}

export const SettingsContext = createContext<SettingsAccess | null>(null)

export function useSettings(): SettingsAccess {
  const access = useContext(SettingsContext)
  if (!access) throw new Error('useSettings needs a SettingsContext above it')
  return access
}
