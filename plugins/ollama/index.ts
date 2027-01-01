import os from 'node:os'
import path from 'node:path'
import type { PluginModule } from '../../core/contract'
import { placeOf, readProcesses } from '../../core/process-watch'
import { createCli } from './cli'
import { createServer } from './server'

/** `system` is replaced in tests. */
export const createOllama = (system = { processes: readProcesses, placeOf }): PluginModule => ({
  async activate({ dataDir, log, settings }) {
    const { port } = settings('ollama/server')
    // For tests, so that they never look at this computer's own chats.
    const dir = process.env.OPERATOR_OLLAMA_DIR ?? path.join(os.homedir(), '.ollama')
    return {
      agents: { ollama: {} },
      platforms: {
        'ollama/cli': createCli({ dir, dataDir, log, system }),
        'ollama/server': createServer({ dir, dataDir, log, port: typeof port === 'string' ? port : '11434' }),
      },
    }
  },
})

export default createOllama()
