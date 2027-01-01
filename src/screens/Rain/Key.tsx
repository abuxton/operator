import { DOINGS, FULLNESS, NOT_KNOWN, NOTHING, PLACES, STATES, type Mark } from '../../../core/marks'
import { ICONS, RABBIT } from '../../rain/icons'
import { AgentMark, Icon } from '../../shell/AgentMark'
import type { AgentLook } from '../../shell/usePlugins'
import styles from './Rain.module.css'

const COLUMNS: [string, Partial<Record<Mark, string>>][] = [
  ['Where it runs', { ...PLACES, unknown: NOT_KNOWN }],
  ['State', { ...STATES, unknown: NOT_KNOWN }],
  ['What it’s doing', { ...DOINGS, nothing: NOTHING, unknown: NOT_KNOWN }],
  ['Context', { ...FULLNESS, unknown: NOT_KNOWN }],
]

/** What the five marks at the top of every session mean. */
export function Key({ agents }: { agents: AgentLook[] }) {
  return (
    <section id="marks" className={styles.key} aria-label="What the marks mean">
      <div>
        <h2>Agent</h2>
        <ul>{agents.map(({ name, sigil, icon, color }) => <li key={name}><b style={{ color }} aria-hidden="true"><AgentMark sigil={sigil} icon={icon} /></b> {name}</li>)}</ul>
      </div>
      {COLUMNS.map(([title, marks]) => (
        <div key={title}>
          <h2>{title}</h2>
          <ul>
            {(Object.entries(marks) as [Mark, string][]).map(([mark, words]) => (
              <li key={mark}><MarkIcon mark={mark} /> {words}{mark === 'waiting' && <small>A question or a permission</small>}{mark === 'idle' && <small>Its turn is done</small>}</li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}

const MarkIcon = ({ mark }: { mark: Mark }) =>
  (mark === 'waiting' ? <b className={styles.rabbit} aria-hidden="true">{RABBIT}</b> : <b aria-hidden="true"><Icon path={ICONS[mark]} /></b>)
