import os from 'node:os'
import path from 'node:path'
import type { PluginModule } from '../../core/contract'
import { placeOf, readProcesses } from '../../core/process-watch'
import { createCli } from './cli'
import { codexSkills } from './lib/skills'

/** `system` is replaced in tests. */
export const createCodex = (system = { processes: readProcesses, placeOf }): PluginModule => ({
  async activate(ctx) {
    const { dataDir } = ctx.settings('codex/cli')
    const home = os.homedir()
    const usual = path.join(home, '.codex')
    // For tests, so that they never read this computer's own.
    const testAgents = process.env.OPERATOR_AGENTS_DIR
    // An app opened from the Dock doesn't see shell variables, so the setting comes first.
    const dir = [dataDir, process.env.CODEX_HOME].find((folder): folder is string => typeof folder === 'string' && folder.trim() !== '') ?? usual
    return {
      agents: { codex: codexSkills({ dir, agentsDir: testAgents ?? path.join(home, '.agents'), systemDir: path.join(testAgents ?? '/etc/codex', testAgents ? 'no-system' : 'skills') }) },
      platforms: { 'codex/cli': createCli({ dir, home: dir === usual ? undefined : dir, log: ctx.log, system, unreadable: (count) => ctx.unreadable('codex/cli', count) }) },
    }
  },
})

export default createCodex()
