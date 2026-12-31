import os from 'node:os'
import type { PluginModule } from '../../core/contract'
import { createCli } from './cli'
import { claudeDir } from './lib/config-dir'

const claude: PluginModule = {
  async activate(ctx) {
    const { dataDir } = ctx.settings('claude/cli')
    const home = os.homedir()
    const dir = claudeDir({ setting: typeof dataDir === 'string' ? dataDir : '', env: process.env.CLAUDE_CONFIG_DIR, home })
    const configDir = dir === claudeDir({ home }) ? undefined : dir
    return {
      agents: { claude: {} },
      platforms: { 'claude/cli': createCli({ dir, configDir, log: ctx.log, unreadable: (count) => ctx.unreadable('claude/cli', count) }) },
    }
  },
}

export default claude
