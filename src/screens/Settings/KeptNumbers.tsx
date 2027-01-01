import { useState } from 'react'
import { formatDate, formatSessions } from '../../../core/format'
import { localDay } from '../../../core/stats'
import { Confirm } from '../../ascii/Confirm'
import { useHistory } from '../../shell/useHistory'
import styles from './Settings.module.css'

/** What Operator remembers of sessions, where, and a way to forget it. */
export function KeptNumbers({ act }: { act(action: Promise<unknown>): void }) {
  const history = useHistory()
  const [asking, setAsking] = useState(false)
  const gone = history?.sessions.length ?? 0
  const unchecked = history?.unchecked ?? 0
  const maybe = unchecked ? `${formatSessions(unchecked)} can't be checked now.` : ''
  const status = [gone && `${formatSessions(gone)} in it no longer on disk.`, maybe].filter(Boolean).join(' ') || 'All of it is still on disk.'
  return (
    <section id="kept-numbers">
      <h2>Daily numbers</h2>
      <p className={styles.hint}>
        Agents delete old sessions. So that TOKENS and ACTIVITY still count them, Operator keeps each session's tokens per day, cost, models,
        times and project folder on this computer. It never keeps titles, prompts or notes here.
      </p>
      <div className={styles.field}>
        <code className={styles.path}>{history?.folder}</code>
        <span>{history && `Since ${formatDate(localDay(history.began))}. ${status}`}</span>
      </div>
      <button className={styles.action} disabled={!history} onClick={() => setAsking(true)}>CLEAR</button>
      {asking && (
        <Confirm title="Forget the daily numbers?" action="CLEAR" onCancel={() => setAsking(false)}
          onConfirm={() => { setAsking(false); act(window.operator.history.clear()) }}>
          {gone > 0 && `${formatSessions(gone)} no longer on disk will disappear from TOKENS and ACTIVITY. `}
          {maybe && `${maybe} If their agent is off or can't be read, turn it on or fix it first to see whether they are still on disk. `}
          {gone + unchecked ? "This can't be undone." : 'No session is lost now: all of them are still on disk.'}
          {' '}Operator goes on counting those that are on disk.
        </Confirm>
      )}
    </section>
  )
}
