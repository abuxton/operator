import type { PluginManifest } from './manifest'
import type { SessionRecord } from './session'

/** A valid manifest and session for tests to vary. */
export const manifest = (over: Record<string, unknown> = {}): PluginManifest => ({
  id: 'acme',
  name: 'Acme',
  version: '1.0.0',
  contract: 1,
  main: 'index.js',
  contributes: [
    { kind: 'agent', id: 'acme', name: 'Acme', sigil: 'A' },
    { kind: 'platform', id: 'acme/cli', agent: 'acme', surface: 'cli', name: 'Acme CLI' },
  ],
  access: { reads: [], writes: [], network: [] },
  ...over,
} as PluginManifest)

export const record = (over: Partial<SessionRecord> = {}): SessionRecord => ({
  nativeId: 's1',
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-01T11:00:00.000Z',
  status: 'idle',
  kind: 'coding',
  promptCount: 1,
  toolsUsed: [],
  agentTypes: [],
  models: [],
  ...over,
})
