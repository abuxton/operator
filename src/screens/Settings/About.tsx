import { useState } from 'react'
import type { UpdateStatus } from '../../../core/api'
import { CopyButton } from '../../shell/CopyButton'
import styles from './Settings.module.css'

const REPOSITORY = 'https://github.com/abuxton/operator'
/** What the README says to run, after getting the new commits. */
const UPDATE_CLONE = 'git pull && npm install && npm run dev'

const NEWS: Record<UpdateStatus['state'], string> = {
  unknown: 'Not checked yet.',
  newest: 'There is no newer version.',
  newer: '',
  failed: "GitHub couldn't be reached, so there may be a newer version.",
}

interface Props {
  status: UpdateStatus | null
  /** Whether Operator checks by itself. */
  checks: boolean
  locked: boolean
  onChecks(on: boolean): void
  act(action: Promise<unknown>): void
}

/** Which version this is, whether there is a newer one, and how to get it. */
export function About({ status, checks, locked, onChecks, act }: Props) {
  const [checking, setChecking] = useState(false)
  const open = (url: string) => act(window.operator.app.openExternal(url))
  const check = () => {
    setChecking(true)
    act(window.operator.updates.check().finally(() => setChecking(false)))
  }
  const latest = status?.latest

  return (
    <section id="about">
      <h2>About</h2>
      <div className={styles.field}>
        <span>Operator {status?.version}{status?.build && <span className={styles.build}> {status.build}</span>}</span>
        <div className={styles.choices}>
          <button onClick={() => open(REPOSITORY)}>View on GitHub</button>
        </div>
      </div>

      <div className={styles.field}>
        <span role="status">{checking ? 'Asking GitHub...' : latest ? <b className={styles.newer}>{latest.version} is out.</b> : status && NEWS[status.state]}</span>
        <div className={styles.choices}>
          {latest && <button onClick={() => open(latest.url)}>{status.clone ? "WHAT'S NEW" : `GET ${latest.version}`}</button>}
          <button disabled={checking} onClick={check}>CHECK NOW</button>
        </div>
      </div>
      {latest && status.clone && (
        <div className={styles.field}>
          <span>Quit Operator, then run this in your clone:<br /><code className={styles.path}>{UPDATE_CLONE}</code></span>
          <div className={styles.choices}><CopyButton text={UPDATE_CLONE} /></div>
        </div>
      )}

      <fieldset className={styles.lock} disabled={locked}>
        <label className={styles.field}>
          Check for a new version every day
          <input type="checkbox" checked={checks} onChange={(event) => onChecks(event.target.checked)} />
        </label>
      </fieldset>
    </section>
  )
}
