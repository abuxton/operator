import { useState } from 'react'
import type { UpdateRun, UpdateStatus } from '../../../core/api'
import { CopyButton } from '../../shell/CopyButton'
import { reasonOf } from '../../shell/reason'
import styles from './Settings.module.css'

const REPOSITORY = 'https://github.com/abuxton/operator'

const NEWS: Record<UpdateStatus['state'], string> = {
  unknown: 'Not checked yet.',
  newest: 'There is no newer version.',
  newer: '',
  failed: "GitHub couldn't be reached, so there may be a newer version.",
}

const BREW_UPGRADE = 'brew upgrade --cask abuxton/operator/operator'

/** What scripts/update-clone.mjs does itself when an update fails. */
const goBack = (commit: string) => `git reset --keep ${commit} && npm install --no-save`

/** The button that updates a clone. Git's part of it only ever adds commits to the branch the person is on. */
function CloneUpdate({ ran }: { ran?: UpdateRun }) {
  const [step, setStep] = useState<'ready' | 'checking' | 'closing'>('ready')
  const [problem, setProblem] = useState(ran?.problem)
  const update = async () => {
    setStep('checking')
    setProblem(undefined)
    try {
      const result = await window.operator.updates.updateClone()
      setProblem(result.problem)
      setStep(result.problem ? 'ready' : 'closing')
    } catch (error) {
      setProblem(reasonOf(error))
      setStep('ready')
    }
  }
  return (
    <>
      <div className={styles.field}>
        <span role="status" className={styles.explain}>
          {step === 'checking' ? 'Checking your clone...'
            : step === 'closing' ? 'Closing. Operator opens again when the update is done.'
              : <>Gets the new commits on your branch, installs what they need and starts Operator again. If it doesn't come back, use <code>npm run dev</code>.</>}
        </span>
        <div className={styles.choices}>
          <button disabled={step !== 'ready'} onClick={() => void update()}>UPDATE</button>
        </div>
      </div>
      {problem && <p role="alert" className={styles.problem}>{problem}</p>}
      {ran && !ran.problem && step === 'ready' && !problem && (
        <div className={styles.hint}>
          <p>Updated from {ran.from} to {ran.to}. To go back, quit Operator and run this in your clone. It takes commits made since off your branch too.</p>
          <div className={styles.field}>
            <code className={styles.path}>{goBack(ran.from)}</code>
            <div className={styles.choices}><CopyButton text={goBack(ran.from)} /></div>
          </div>
        </div>
      )}
    </>
  )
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
          {latest && <button onClick={() => open(latest.url)}>{status.clone || status.brew ? "WHAT'S NEW" : `GET ${latest.version}`}</button>}
          <button disabled={checking} onClick={check}>CHECK NOW</button>
        </div>
      </div>
      {status?.clone && <CloneUpdate ran={status.ran} />}
      {latest && status.brew && (
        <div className={styles.hint}>
          <p>Homebrew installed Operator, so it also brings the new version. Run this in a terminal. Homebrew closes Operator first, and may get a version a little later than GitHub.</p>
          <div className={styles.field}>
            <code className={styles.path}>{BREW_UPGRADE}</code>
            <div className={styles.choices}><CopyButton text={BREW_UPGRADE} /></div>
          </div>
        </div>
      )}

      <div className={styles.field}>
        <span>Operator is free software, under the MIT licence. It contains code and fonts from other projects.</span>
        <div className={styles.choices}>
          <button onClick={() => act(window.operator.app.openNotices())}>LICENCES</button>
        </div>
      </div>

      <fieldset className={styles.lock} disabled={locked}>
        <label className={styles.field}>
          Check for a new version every day
          <input type="checkbox" checked={checks} onChange={(event) => onChecks(event.target.checked)} />
        </label>
      </fieldset>
    </section>
  )
}
