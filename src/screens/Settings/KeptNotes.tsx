import { useEffect, useState } from 'react'
import type { KeptNotes as Kept } from '../../../core/api'
import { formatSessions } from '../../../core/format'
import { Confirm } from '../../ascii/Confirm'
import { forgetEdits } from '../Sessions/useMeta'
import styles from './Settings.module.css'

function useKeptNotes(): Kept | null {
  const [kept, setKept] = useState<Kept | null>(null)
  useEffect(() => {
    let latest = 0
    let open = true
    const load = () => {
      const mine = ++latest
      window.operator.notes.get().then((next) => { if (open && mine === latest) setKept(next) }, console.error)
    }
    load()
    const stop = window.operator.on('sessions.changed', load)
    return () => { open = false; stop() }
  }, [])
  return kept
}

const files = (count: number) => `${count} damaged file${count === 1 ? '' : 's'}`
const amount = ({ sessions, damaged }: { sessions: number; damaged: number }) =>
  [(sessions > 0 || !damaged) && formatSessions(sessions), damaged > 0 && files(damaged)].filter(Boolean).join(' and ')

/** Where the person's own notes and tags are, how many there are, and a way to delete them. */
export function KeptNotes({ agents, act }: { agents: { id: string; name: string }[]; act(action: Promise<unknown>): void }) {
  const kept = useKeptNotes()
  /** An agent, or '' for all of them. */
  const [asking, setAsking] = useState<string | null>(null)
  const counts = kept?.counts ?? []
  const total = counts.reduce((sum, { sessions, damaged }) => ({ sessions: sum.sessions + sessions, damaged: sum.damaged + damaged }), { sessions: 0, damaged: 0 })
  const nameOf = (id: string) => agents.find((agent) => agent.id === id)?.name ?? id
  const asked = asking ? counts.find(({ agent }) => agent === asking) : total
  const clear = (agent: string) => act(window.operator.notes.clear(agent || undefined).finally(() => forgetEdits(agent)))
  const several = counts.length > 1

  return (
    <section id="kept-notes">
      <h2>Your notes and tags</h2>
      <p className={styles.hint}>
        The tags, notes, pins and names you give sessions, and which ones you archived, are kept here on this computer, and never in an agent's own files.
      </p>
      <div className={styles.field}>
        <code className={styles.path}>{kept?.folder}</code>
        <span>{kept && (counts.length ? `On ${amount(total)}.` : 'None yet.')}</span>
      </div>
      <div className={styles.actions}>
        <button className={styles.action} disabled={!kept} onClick={() => act(window.operator.notes.show())}>SHOW FOLDER</button>
        <button className={styles.action} disabled={!counts.length} onClick={() => setAsking('')}>{several ? 'CLEAR ALL' : 'CLEAR'}</button>
      </div>
      {several && counts.map((count) => (
        <div key={count.agent} className={styles.field}>
          <span>{nameOf(count.agent)}: {amount(count)}</span>
          <div className={styles.choices}>
            <button aria-label={`Clear ${nameOf(count.agent)}`} onClick={() => setAsking(count.agent)}>CLEAR</button>
          </div>
        </div>
      ))}
      {asking !== null && asked && (
        <Confirm title={`Delete your notes and tags${asking && ` for ${nameOf(asking)}`}?`} action="CLEAR" onCancel={() => setAsking(null)}
          onConfirm={() => { setAsking(null); clear(asking) }}>
          This deletes your tags, notes, pins and names for {amount(asked)}. It can't be undone. Those you archived show again. The sessions themselves aren't touched, and tags by folder stay.
        </Confirm>
      )}
    </section>
  )
}
