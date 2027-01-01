import type { Changed } from '../../../../core/installing'
import type { SkillPlace } from '../../../../core/skills'
import type { StagedSkill } from '../../../../core/staging'
import sessions from '../../Sessions/Sessions.module.css'
import styles from './Install.module.css'

/** What happened to each skill, and what the person may want to do next. */
export function Result({ changed, skills, place, updated, onClose }: { changed: Changed[]; skills: StagedSkill[]; place?: SkillPlace; updated: boolean; onClose(): void }) {
  const words = { done: updated ? 'updated' : 'installed', undone: 'taken out again', failed: updated ? 'not updated' : 'not installed' }
  return (
    <div className={styles.confirm}>
      <ul aria-label="Results">
        {changed.map(({ id, state, why }) => (
          <li key={id} data-state={state}><b>{skills.find((skill) => skill.id === id)?.name ?? id}</b>: {words[state]}.{why && <> {why}</>}</li>
        ))}
      </ul>
      {changed.some(({ state }) => state === 'done') && (
        <>
          <p>An agent that is running may only see it in its next session.</p>
          {place?.dir && <p>Commit <code>skills-lock.json</code> and the skills’ folders in {place.name}, so that others get the same skills. Operator never commits anything.</p>}
        </>
      )}
      <button className={`${sessions.button} ${styles.main}`} onClick={onClose}>SEE YOUR SKILLS</button>
    </div>
  )
}
