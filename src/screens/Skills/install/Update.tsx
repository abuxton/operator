import { useState } from 'react'
import { mustBeRead, type Changed } from '../../../../core/installing'
import type { Skill } from '../../../../core/skills'
import type { Staged } from '../../../../core/staging'
import { reasonOf } from '../../../shell/reason'
import sessions from '../../Sessions/Sessions.module.css'
import styles from './Install.module.css'
import { StagedSkillView } from './StagedSkill'

/** The new version of an installed skill, to read before it takes the place of the old one. */
export function Update({ staged, skill, skillId, onReviewed, onDone }: { staged: Staged; skill: Skill; skillId: string; onReviewed(id: string): Promise<void>; onDone(changed: Changed): Promise<void> }) {
  const [read, setRead] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const fresh = staged.skills.find(({ id }) => id === skillId)
  if (!fresh) return <p>{skill.name} isn’t in this collection any more. Yours stays as it is.</p>
  const same = fresh.hash !== '' && fresh.hash === skill.hash
  const ready = (!mustBeRead(fresh) || read) && !busy && fresh.hash !== ''
  const update = () => {
    setBusy(true)
    setProblem('')
    window.operator.skills.update(skill.key, staged.id).then(onDone).catch((error) => { setProblem(reasonOf(error)); setBusy(false) })
  }
  return (
    <>
      <StagedSkillView staged={staged} skill={fresh} onReviewed={onReviewed} />
      <div className={styles.confirm}>
        {same ? <p>It is the same as the one you have.</p> : (
          <>
            <p>This takes the place of the one in <code>{skill.folder}</code>, with any changes that were made to it there.</p>
            {mustBeRead(fresh) && (
              <label className={styles.read}>
                <input type="checkbox" checked={read} onChange={(event) => setRead(event.target.checked)} />
                <span>I’ve read what this version can do. It was flagged, checked by nobody, or can run something.</span>
              </label>
            )}
            {problem && <p role="alert" className={sessions.problem}>ERROR: {problem}</p>}
            <button className={`${sessions.button} ${styles.main}`} aria-disabled={!ready} onClick={() => { if (ready) update() }}>{busy ? 'UPDATING…' : 'UPDATE'}</button>
          </>
        )}
      </div>
    </>
  )
}
