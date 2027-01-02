import os from 'node:os'
import path from 'node:path'
import type { PluginModule } from '../../core/contract'
import { readProcesses } from '../../core/process-watch'
import { createCli } from './cli'
import { grokSkills } from './lib/skills'

/** `processes` is replaced in tests. */
export const createGrok = (processes = readProcesses): PluginModule => ({
  async activate(ctx) {
    const { dataDir } = ctx.settings('grok/cli')
    const home = os.homedir()
    const usual = path.join(home, '.grok')
    // For tests, so that they never read this computer's own.
    const testAgents = process.env.OPERATOR_AGENTS_DIR
    // An app opened from the Dock doesn't see shell variables, so the setting comes first.
    const dir = [dataDir, process.env.GROK_HOME].find((folder): folder is string => typeof folder === 'string' && folder.trim() !== '') ?? usual
    return {
      agents: { grok: grokSkills({ dir, agentsDir: testAgents ?? path.join(home, '.agents'), home: testAgents ? path.join(testAgents, 'home') : home }) },
      platforms: { 'grok/cli': createCli({ dir, home: dir === usual ? undefined : dir, log: ctx.log, processes, unreadable: (count) => ctx.unreadable('grok/cli', count) }) },
    }
  },
})

export default createGrok()
