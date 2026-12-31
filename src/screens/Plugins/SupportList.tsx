import { useId, useState } from 'react'
import type { PluginList } from '../../../core/plugins'
import { foundWords, issueLink, matchesName, STATUS_WORDS, type OtherAgent } from '../../../core/support'
import screen from '../Screen.module.css'
import type { Act } from './Plugins'
import styles from './Plugins.module.css'

interface Props { others: OtherAgent[] | null; plugins: PluginList['plugins']; act: Act }

/** The agents that have no plugin: which are on this computer, and why Operator can't watch them. */
export function SupportList({ others, plugins, act }: Props) {
  const [text, setText] = useState('')
  const id = useId()
  const typed = text.trim()
  const shown = (others ?? []).filter(({ name }) => !typed || matchesName(name, typed))
  // Someone may look here for one that works.
  const nameOf = (agent: string) => plugins.find((plugin) => plugin.kind === 'agent' && plugin.id === agent)?.name ?? ''
  const working = typed
    ? plugins.filter(({ kind, name, agent }) => kind === 'platform' && matchesName(`${name} ${nameOf(agent)}`, typed)) : []

  return (
    <section id="others" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>Other agents</h2>
      <p className={screen.dim}>These have no plugin. Operator checks only whether their folder is there, and reads nothing in it.</p>
      <div className={styles.search}>
        <label htmlFor={id}>Find an agent</label>
        <input id={id} type="search" value={text} maxLength={60} onChange={(event) => setText(event.target.value)} />
      </div>
      {others && typed && !shown.length && !working.length && (
        <div role="status" className={styles.step}>
          <span>Operator doesn't know this one.</span>
          <button className={styles.action} onClick={() => act(window.operator.app.openExternal(issueLink(`Agent support: ${typed}`)))}>ASK FOR IT</button>
        </div>
      )}
      <ul className={styles.others} aria-label="Other agents">
        {working.map(({ id: platform, name, agent }) => (
          <li key={platform}>
            <div className={styles.line}>
              <span className={styles.platformName}>{name}</span>
              <button className={styles.action} aria-label={`Show ${name}`}
                onClick={() => document.getElementById(`agent-${agent}`)?.scrollIntoView()}>SHOW</button>
            </div>
            <p>This one has a plugin.</p>
          </li>
        ))}
        {shown.map((other) => (
          <li key={other.id}>
            <div className={styles.line}>
              <span className={styles.platformName}>{other.name}</span>
              {other.found && <span className={styles.found}>FOUND ON THIS COMPUTER</span>}
              <span className={styles.state}>{STATUS_WORDS[other.status]}</span>
            </div>
            {other.found && <p>{foundWords(other)}</p>}
            <p className={styles.facts}>{other.why}</p>
            {other.instead && <p>{other.instead}</p>}
          </li>
        ))}
      </ul>
    </section>
  )
}
