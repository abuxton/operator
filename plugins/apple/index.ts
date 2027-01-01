import os from 'node:os'
import path from 'node:path'
import type { PluginModule } from '../../core/contract'
import { placeOf, readProcesses } from '../../core/process-watch'
import { createFm } from './fm'

/** `system` is replaced in tests. */
export const createApple = (system = { processes: readProcesses, placeOf }): PluginModule => ({
  async activate({ dataDir, log, settings, unreadable }) {
    const set = settings('apple/fm').dataDir
    // fm has no variable for its folder. This one is for tests, so that they never read this computer's own chats.
    const usual = process.env.OPERATOR_APPLE_FM_DIR ?? path.join(os.homedir(), '.fm')
    const dir = typeof set === 'string' && set.trim() !== '' ? set : usual
    return {
      agents: { apple: {} },
      platforms: {
        'apple/fm': createFm({
          dir, dataDir, log, system,
          resumable: path.resolve(dir) === path.resolve(usual),
          unreadable: (count) => unreadable('apple/fm', count),
        }),
      },
    }
  },
})

export default createApple()
