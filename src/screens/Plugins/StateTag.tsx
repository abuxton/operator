import type { PluginState, PluginStatus } from '../../../core/plugins'
import type { Act } from './Plugins'
import styles from './Plugins.module.css'
import { isOffline } from './sections'

const WORDS: Record<PluginState, string> = {
  disabled: 'OFF',
  starting: 'STARTING',
  ready: 'READY',
  unavailable: 'NOT AVAILABLE',
  stale: 'STALE',
  failed: 'FAILED',
}

export function StateTag({ platform, agentOff }: { platform: PluginStatus; agentOff: boolean }) {
  const offline = isOffline(platform)
  return (
    <span className={styles.state} data-state={offline ? 'offline' : platform.state}>
      {agentOff && platform.enabled ? 'OFF WITH ITS AGENT' : offline ? 'OFFLINE' : WORDS[platform.state]}
    </span>
  )
}

/** Starts a plugin again that stopped. */
export const Retry = ({ platform: { state, packageId }, act }: { platform: PluginStatus; act: Act }) => (state === 'failed' || state === 'stale'
  ? <button className={styles.action} onClick={() => act(window.operator.plugins.retry(packageId))}>RETRY</button> : null)
