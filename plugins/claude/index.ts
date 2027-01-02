import os from 'node:os'
import path from 'node:path'
import type { PluginModule } from '../../core/contract'
import { createCli } from './cli'
import { createDesktop } from './desktop'
import { claudeDir } from './lib/config-dir'
import { claudePackages } from './lib/packages'
import { claudeSkills, managedSkillsDir } from './lib/skills'

const claude: PluginModule = {
  async activate(ctx) {
    const { dataDir } = ctx.settings('claude/cli')
    const home = os.homedir()
    const dir = claudeDir({ setting: typeof dataDir === 'string' ? dataDir : '', env: process.env.CLAUDE_CONFIG_DIR, home })
    const configDir = dir === claudeDir({ home }) ? undefined : dir
    // For tests, so that they never read this computer's own.
    const managedDir = process.env.OPERATOR_CLAUDE_MANAGED_DIR ?? managedSkillsDir(process.platform)
    const appDir = process.env.OPERATOR_CLAUDE_DESKTOP_DIR ?? path.join(home, 'Library', 'Application Support', 'Claude')
    const projectPrompts = new Map<string, string>()
    return {
      agents: { claude: { ...claudeSkills({ dir, managedDir }), ...claudePackages({ dir, configDir }) } },
      platforms: {
        'claude/cli': createCli({ dir, configDir, log: ctx.log, unreadable: (count) => ctx.unreadable('claude/cli', count), projectPrompts }),
        'claude/desktop': createDesktop({ dir: appDir, projectPrompts }),
      },
    }
  },
}

export default claude
