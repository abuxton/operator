import type { PlatformProblem } from '../../core/contract'
import type { PluginList, PluginStatus, RefusedPackage, ScanInfo } from '../../core/plugins'

/** The host knows whether a plugin runs. The session store knows whether its scans work. This is both. */
export function pluginList(
  statuses: PluginStatus[],
  info: (platformId: string) => ScanInfo & { error?: string; problem?: PlatformProblem },
  refused: RefusedPackage[],
): PluginList {
  return {
    plugins: statuses.map((status) => {
      const { error, problem, ...scan } = info(status.id)
      const broken = status.state === 'ready' && error !== undefined
      const unreadable = scan.unreadable + (status.state === 'disabled' ? 0 : status.skipped ?? 0)
      return { ...status, ...scan, unreadable, ...(broken ? { state: scan.sessions ? 'stale' as const : 'failed' as const, reason: error, problem } : {}) }
    }),
    refused,
  }
}
