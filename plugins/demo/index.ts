import type { PluginModule } from '../../core/contract'
import { COUNT, makeDetail, makeSessions } from './sessions'
import { demoPackages } from './packages'
import { demoSkills } from './skills'

/** Invented sessions, for trying Operator out and for its tests. Loads only when OPERATOR_DEMO=1. */
const demo: PluginModule = {
  async activate(ctx) {
    const { quiet, titlePrefix } = ctx.settings('demo/cli')
    let sessions = makeSessions(Date.now()).map((session) => ({
      ...session,
      ...(quiet && session.status === 'running' ? { status: 'ended' as const } : {}),
      ...(titlePrefix && session.title ? { title: `${titlePrefix} ${session.title}` } : {}),
    }))
    const drop = async (nativeId: string) => {
      const found = sessions.find((session) => session.nativeId === nativeId)
      if (!found) return { ok: false as const, error: 'This session is no longer there.' }
      if (found.status === 'running') return { ok: false as const, error: 'This session is still running.' }
      sessions = sessions.filter((session) => session !== found)
      return { ok: true as const }
    }
    ctx.log('info', `Made ${COUNT} sessions`)

    return {
      agents: { demo: { ...demoSkills(ctx.dataDir), ...demoPackages(ctx.dataDir) } },
      platforms: {
        'demo/cli': {
          detect: async () => ({ available: true }),
          scan: async () => sessions,
          async detail(nativeId) {
            const found = sessions.find((session) => session.nativeId === nativeId)
            return found ? makeDetail(found) : null
          },
          archive: drop,
          remove: drop,
        },
        'demo/desktop': {
          detect: async () => ({ available: true }),
          // Every third session was started from the desktop app.
          annotate: async (nativeIds) => Object.fromEntries(nativeIds
            .filter((nativeId) => Number(nativeId.slice(-2)) % 3 === 1)
            .map((nativeId) => [nativeId, { title: `Desktop chat ${nativeId.slice(-2)}`, badges: ['DESKTOP'], where: 'desktop' as const }])),
        },
      },
    }
  },
}

export default demo
