import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { ConfigFileStatus } from '../../../core/api'
import styles from './Settings.module.css'

/** Where the person's settings are kept, what is wrong with them, and a way back to the defaults. */
export function ConfigFile({ status, act }: { status: ConfigFileStatus | null; act(action: Promise<unknown>): void }) {
  const [asking, setAsking] = useState(false)
  const ask = useRef<HTMLButtonElement>(null)
  /** The keyboard goes back to the button that asked. */
  const answer = () => {
    flushSync(() => setAsking(false))
    ask.current?.focus()
  }
  const { open, reset } = window.operator.config
  const problems = [...(status?.locked ? [status.locked] : []), ...(status?.problems ?? [])]

  return (
    <section id="config-file">
      <h2>Config file</h2>
      <p className={styles.hint}>Everything you change here and under PLUGINS is kept in this file. Edit it and save, and Operator follows.</p>
      <div className={styles.field}>
        <code className={styles.path}>{status?.file}</code>
        <div className={styles.choices}>
          <button onClick={() => act(open('config'))}>OPEN FILE</button>
          <button onClick={() => act(open('defaults'))}>SHOW DEFAULTS</button>
        </div>
      </div>
      {problems.length > 0 && (
        <ul className={styles.problems} aria-label="Problems in the config file">
          {problems.map((problem) => <li key={problem}>{problem}</li>)}
        </ul>
      )}
      {asking ? (
        <div className={styles.field} role="group" aria-label="Reset everything">
          <span>Every setting goes back to its default, plugins and tags by folder included. Your file is kept as config.backup.json. Your notes and tags, and the daily numbers, aren't touched.</span>
          <div className={styles.choices}>
            <button onClick={() => { answer(); act(reset()) }}>RESET</button>
            <button autoFocus onClick={answer}>CANCEL</button>
          </div>
        </div>
      ) : <button ref={ask} className={styles.action} onClick={() => setAsking(true)}>RESET EVERYTHING</button>}
    </section>
  )
}
