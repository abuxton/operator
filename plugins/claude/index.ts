import os from 'node:os'
import type { PluginModule } from '../../core/contract'
import { createCli } from './cli'
import { claudeDir } from './lib/config-dir'

const claude: PluginModule = {
  async activate(ctx) {
    const { dataDir } = ctx.settings('claude/cli')
    const dir = claudeDir({ setting: typeof dataDir === 'string' ? dataDir : '', env: process.env.CLAUDE_CONFIG_DIR, home: os.homedir() })
    return {
      agents: { claude: {} },
      platforms: { 'claude/cli': createCli({ dir, log: ctx.log }) },
    }
  },
}

export default claude
