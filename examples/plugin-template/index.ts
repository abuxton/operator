import os from 'node:os'
import path from 'node:path'
import type { PluginModule } from '../../core/contract'
import { createCli } from './cli'

const template: PluginModule = {
  async activate(ctx) {
    const { dataDir } = ctx.settings('plugin-template/cli')
    const usual = path.join(os.homedir(), '.plugin-template')
    // An app opened from the Dock doesn't see shell variables, so the setting comes first.
    const dir = [dataDir, process.env.PLUGIN_TEMPLATE_HOME].find((folder): folder is string => typeof folder === 'string' && folder.trim() !== '') ?? usual
    return {
      agents: { 'plugin-template': {} },
      platforms: {
        'plugin-template/cli': createCli({ dir, log: ctx.log, unreadable: (count) => ctx.unreadable('plugin-template/cli', count) }),
      },
    }
  },
}

export default template
