import type { PluginList, PluginState } from '../../../core/plugins'
import type { Act } from './Plugins'
import styles from './Plugins.module.css'
import { SettingInput } from './SettingInput'
import { Switch } from './Switch'

const WORDS: Record<PluginState, string> = {
  disabled: 'OFF',
  starting: 'STARTING',
  ready: 'READY',
  unavailable: 'NOT AVAILABLE',
  stale: 'STALE',
  failed: 'FAILED',
}

export function PlatformRow({ platform, agentOff, act }: { platform: PluginList['plugins'][number]; agentOff: boolean; act: Act }) {
  const { id, name, packageId, state, reason, enabled, methods, sessions, unreadable, lastScanAt, settings, values } = platform
  const facts = [
    // One that only annotates adds to sessions that another platform found.
    methods.includes('scan') ? `${sessions} session${sessions === 1 ? '' : 's'}` : `adds to ${sessions} session${sessions === 1 ? '' : 's'}`,
    ...(unreadable ? [`${unreadable} unreadable`] : []),
    ...(lastScanAt ? [`last scan ${new Date(lastScanAt).toLocaleTimeString()}`] : []),
  ]
  return (
    <div role="group" aria-label={name} className={styles.platform}>
      <div className={styles.line}>
        <span className={styles.platformName}>{name}</span>
        <span className={styles.state} data-state={state}>{agentOff && enabled ? 'OFF WITH ITS AGENT' : WORDS[state]}</span>
        <Switch label={name} on={enabled} onChange={(on) => act(window.operator.plugins.setEnabled(id, on))} />
      </div>
      {state !== 'disabled' && <p className={styles.facts}>{facts.join(' · ')}</p>}
      {reason && <p className={styles.reason} data-state={state}>{reason}</p>}
      {(state === 'failed' || state === 'stale') && (
        <button className={styles.action} onClick={() => act(window.operator.plugins.retry(packageId))}>RETRY</button>
      )}
      {settings.length > 0 && (
        <details>
          <summary>Settings</summary>
          {settings.map((field) => (
            <SettingInput key={field.key} platformId={id} field={field} value={values[field.key]} act={act} />
          ))}
        </details>
      )}
    </div>
  )
}
