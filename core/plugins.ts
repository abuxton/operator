import type { LogLevel, PluginManifest, SettingField, SettingValues } from './contract'

export type PluginState = 'disabled' | 'starting' | 'ready' | 'unavailable' | 'stale' | 'failed'

export interface LogLine { at: string; level: LogLevel; message: string }

/** One agent or platform, as the PLUGINS screen shows it. */
export interface PluginStatus {
  id: string
  kind: 'agent' | 'platform'
  /** For an agent, its own id. */
  agent: string
  name: string
  sigil?: string
  glyphs?: string
  surface?: string
  packageId: string
  version: string
  access: PluginManifest['access']
  /** The person's own switch. A platform that is on still doesn't run while its agent is off. */
  enabled: boolean
  state: PluginState
  /** Why it is unavailable, stale or failed. */
  reason?: string
  /** The optional methods it has. */
  methods: string[]
  settings: SettingField[]
  values: SettingValues
  /** The package's latest log lines, oldest first. */
  log: LogLine[]
}

export interface RefusedPackage { folder: string; reason: string }

export interface ScanInfo { lastScanAt?: string; sessions: number; unreadable: number }

export interface PluginList {
  plugins: (PluginStatus & ScanInfo)[]
  refused: RefusedPackage[]
}
