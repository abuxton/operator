import os from 'node:os'
import path from 'node:path'
import type { PluginModule } from '../../core/contract'
import { placeOf, readProcesses } from '../../core/process-watch'
import { createCli } from './cli'
import type { System } from './lib/open'
import { piSkills } from './lib/skills'

/** `system` is replaced in tests. */
export const createPi = (system: System = { processes: readProcesses, placeOf }): PluginModule => ({
  async activate(ctx) {
    const { dataDir, sessionDir } = ctx.settings('pi/cli')
    const usual = path.join(os.homedir(), '.pi', 'agent')
    const first = (...folders: unknown[]) => folders.find((folder): folder is string => typeof folder === 'string' && folder.trim() !== '')
    // An app opened from the Dock doesn't see shell variables, so the settings come first.
    const dir = first(dataDir, process.env.PI_CODING_AGENT_DIR) ?? usual
    const sessions = first(sessionDir, process.env.PI_CODING_AGENT_SESSION_DIR) ?? path.join(dir, 'sessions')
    return {
      // The variable is for tests, so that they never read this computer's own.
      agents: { pi: piSkills({ dir, agentsDir: process.env.OPERATOR_AGENTS_DIR ?? path.join(os.homedir(), '.agents') }) },
      platforms: { 'pi/cli': createCli({ dir, sessions, home: dir === usual ? undefined : dir, log: ctx.log, system, unreadable: (count) => ctx.unreadable('pi/cli', count) }) },
    }
  },
})

export default createPi()
