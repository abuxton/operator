import type { LogLevel, PlatformProblem, PluginManifest, Requirement, SettingField, SettingValues } from './contract'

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
  /** An SVG path, in a box of 24 by 24. */
  icon?: string
  glyphs?: string
  surface?: string
  packageId: string
  version: string
  access: PluginManifest['access']
  /** The person's own switch. A platform that is on still doesn't run while its agent is off. */
  enabled: boolean
  state: PluginState
  /** Why it is unavailable, stale or failed. On one that is ready: why only what it saw earlier shows. */
  reason?: string
  /** Which kind of problem that is, if it is one with its own help. */
  problem?: PlatformProblem | 'wrong-os'
  /** What the person has to have or change outside Operator for it. */
  requires?: Requirement[]
  /** What a platform can't show, in sentences. */
  limits?: string[]
  /** How many sessions its latest scan skipped. */
  skipped?: number
  /** The optional methods it has. */
  methods: string[]
  settings: SettingField[]
  values: SettingValues
  /** The package's latest log lines, oldest first. */
  log: LogLine[]
}

export interface RefusedPackage { folder: string; reason: string }

/** `unreadable` counts the sessions the plugin skipped and those Operator refused. */
export interface ScanInfo { lastScanAt?: string; sessions: number; unreadable: number }

export interface PluginList {
  plugins: (PluginStatus & ScanInfo)[]
  refused: RefusedPackage[]
}
