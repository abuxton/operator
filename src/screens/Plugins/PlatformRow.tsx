import type { PluginList } from '../../../core/plugins'
import type { Act, OpenPage } from './Plugins'
import styles from './Plugins.module.css'
import { Problem } from './Problem'
import { helpFor } from './sections'
import { Retry, StateTag } from './StateTag'
import { Switch } from './Switch'

type Plugin = PluginList['plugins'][number]

/** One client of an agent, in the list. */
export function PlatformRow({ platform, agent, act, onOpen }: { platform: Plugin; agent: Plugin; act: Act; onOpen: OpenPage }) {
  const { id, name, state, limits, enabled, methods, sessions, unreadable, lastScanAt } = platform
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
        {limits && <button className={styles.limited} aria-label={`LIMITED: what ${name} can't show`} onClick={() => onOpen(agent.id, 'plugin-limits')}>LIMITED</button>}
        <StateTag platform={platform} agentOff={!agent.enabled} />
        <Switch label={name} on={enabled} onChange={(on) => act(window.operator.plugins.setEnabled(id, on))} />
      </div>
      {state !== 'disabled' && <p className={styles.facts}>{facts.join(' · ')}</p>}
      <Problem platform={platform} help={helpFor(agent, platform)} onHelp={(section) => onOpen(agent.id, section)} />
      <Retry platform={platform} act={act} />
    </div>
  )
}
