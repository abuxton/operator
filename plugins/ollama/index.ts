import os from 'node:os'
import path from 'node:path'
import type { PluginModule } from '../../core/contract'
import { placeOf, readProcesses } from '../../core/process-watch'
import { createCli } from './cli'
import { ollamaSkills, ownSkillsDir } from './lib/skills'
import { createServer } from './server'

/** `system` is replaced in tests. */
export const createOllama = (system = { processes: readProcesses, placeOf }): PluginModule => ({
  async activate({ dataDir, log, settings }) {
    const { port } = settings('ollama/server')
    // For tests, so that they never look at this computer's own chats and skills.
    const { OPERATOR_OLLAMA_DIR: testDir, OPERATOR_AGENTS_DIR: testAgents } = process.env
    const home = os.homedir()
    const dir = testDir ?? path.join(home, '.ollama')
    const ownDir = testDir ? path.join(testDir, 'skills') : ownSkillsDir({ home, env: process.env })
    return {
      agents: { ollama: ollamaSkills({ ownDir, agentsDir: testAgents ?? path.join(home, '.agents') }) },
      platforms: {
        'ollama/cli': createCli({ dir, dataDir, log, system }),
        'ollama/server': createServer({ dir, dataDir, log, port: typeof port === 'string' ? port : '11434' }),
      },
    }
  },
})

export default createOllama()
