import os from 'node:os'
import path from 'node:path'
import type { PluginModule } from '../../core/contract'
import { createCli } from './cli'
import { copilotSkills } from './lib/skills'

const copilot: PluginModule = {
  async activate(ctx) {
    const { dataDir } = ctx.settings('copilot/cli')
    const home = os.homedir()
    const usual = path.join(home, '.copilot')
    // For tests, so that they never read this computer's own.
    const agentsDir = process.env.OPERATOR_AGENTS_DIR ?? path.join(home, '.agents')
    // An app opened from the Dock doesn't see shell variables, so the setting comes first.
    const dir = [dataDir, process.env.COPILOT_HOME].find((folder): folder is string => typeof folder === 'string' && folder.trim() !== '') ?? usual
    return {
      agents: { copilot: copilotSkills({ dir, agentsDir, home, more: process.env.COPILOT_SKILLS_DIRS }) },
      platforms: { 'copilot/cli': createCli({ dir, home: dir === usual ? undefined : dir, dataDir: ctx.dataDir, log: ctx.log, unreadable: (count) => ctx.unreadable('copilot/cli', count) }) },
    }
  },
}

export default copilot
