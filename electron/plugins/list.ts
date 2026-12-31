import type { PluginList, PluginStatus, RefusedPackage, ScanInfo } from '../../core/plugins'

/** The host knows whether a plugin runs. The session store knows whether its scans work. This is both. */
export function pluginList(
  statuses: PluginStatus[],
  info: (platformId: string) => ScanInfo & { error?: string },
  refused: RefusedPackage[],
): PluginList {
  return {
    plugins: statuses.map((status) => {
      const { error, ...scan } = info(status.id)
      const broken = status.state === 'ready' && error !== undefined
      return { ...status, ...scan, ...(broken ? { state: scan.sessions ? 'stale' as const : 'failed' as const, reason: error } : {}) }
    }),
    refused,
  }
}
