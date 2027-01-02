import os from 'node:os'
import path from 'node:path'
import type { PluginModule } from '../../core/contract'
import { placeOf, readProcesses } from '../../core/process-watch'
import { createCli } from './cli'
import type { System } from './lib/open'
import { openCodeSkills } from './lib/skills'

/** `system` is replaced in tests. */
export const createOpenCode = (system: System = { processes: readProcesses, placeOf }): PluginModule => ({
  async activate(ctx) {
    const { dataDir } = ctx.settings('opencode/cli')
    const home = os.homedir()
    // On a Mac too.
    const usual = path.join(home, '.local', 'share', 'opencode')
    // For tests, so that they never read this computer's own.
    const testAgents = process.env.OPERATOR_AGENTS_DIR
    const within = (folder: string | undefined) => (folder?.trim() ? path.join(folder, 'opencode') : undefined)
    // An app opened from the Dock doesn't see shell variables, so the setting comes first.
    const dir = (typeof dataDir === 'string' && dataDir.trim() ? dataDir : undefined) ?? process.env.OPERATOR_OPENCODE_DIR ?? within(process.env.XDG_DATA_HOME) ?? usual
    return {
      agents: {
        opencode: openCodeSkills({
          configDir: within(testAgents ? path.join(testAgents, 'config') : process.env.XDG_CONFIG_HOME) ?? path.join(home, '.config', 'opencode'),
          agentsDir: testAgents ?? path.join(home, '.agents'), home: testAgents ? path.join(testAgents, 'home') : home,
        }),
      },
      platforms: { 'opencode/cli': createCli({ dir, home: dir === usual ? undefined : dir, log: ctx.log, system, unreadable: (count) => ctx.unreadable('opencode/cli', count) }) },
    }
  },
})

export default createOpenCode()
