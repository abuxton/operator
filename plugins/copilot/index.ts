import os from 'node:os'
import path from 'node:path'
import type { PluginModule } from '../../core/contract'
import { createCli } from './cli'

const copilot: PluginModule = {
  async activate(ctx) {
    const { dataDir } = ctx.settings('copilot/cli')
    const usual = path.join(os.homedir(), '.copilot')
    // An app opened from the Dock doesn't see shell variables, so the setting comes first.
    const dir = [dataDir, process.env.COPILOT_HOME].find((folder): folder is string => typeof folder === 'string' && folder.trim() !== '') ?? usual
    return {
      agents: { copilot: {} },
      platforms: { 'copilot/cli': createCli({ dir, home: dir === usual ? undefined : dir, dataDir: ctx.dataDir, log: ctx.log, unreadable: (count) => ctx.unreadable('copilot/cli', count) }) },
    }
  },
}

export default copilot
