import type { InstallPlan } from '../../../../core/installing'
import type { SkillPlace } from '../../../../core/skills'
import type { Staged, StagedSkill } from '../../../../core/staging'
import { AgentMark } from '../../../shell/AgentMark'
import type { AgentLook } from '../../../shell/usePlugins'
import { ExternalLink } from '../../../shell/ExternalLink'
import sessions from '../../Sessions/Sessions.module.css'
import { ReviewTag } from '../SkillRow'
import page from '../Skills.module.css'
import { count, LEFT_OUT, TAKEN } from '../words'
import styles from './Install.module.css'
import { StagedSkillView } from './StagedSkill'

/** Every skill of a source: read them one by one, choose some, and say who gets them and where. */
export function Collection({ staged, plan, ticked, chosen, open, places, placeId, agents, agentIds, onTick, onOpen, onReviewed, onPlace, onAgents, onInstall }: {
  staged: Staged
  plan: InstallPlan | null
  ticked: ReadonlySet<string>
  /** Those that are ticked and can be installed in this place. */
  chosen: StagedSkill[]
  open?: string
  places: SkillPlace[]
  placeId: string
  agents: Map<string, AgentLook>
  agentIds: string[]
  onTick(ids: ReadonlySet<string>): void
  onOpen(id: string | undefined): void
  onReviewed(id: string): Promise<void>
  onPlace(id: string): void
  onAgents(ids: string[]): void
  onInstall(): void
}) {
  const { skills } = staged
  const shown = skills.find(({ id }) => id === open)
  const free = plan ? skills.filter(({ id, hash }) => hash && !plan.taken[id]) : []
  const repository = skills.find(({ links }) => links)?.links?.repository
  const at = skills.findIndex(({ id }) => id === open)
  const next = [...skills.slice(at + 1), ...skills.slice(0, Math.max(at, 0))].find(({ reviewed, hash }) => !reviewed && hash)
  const unread = chosen.filter(({ reviewed }) => !reviewed).length
  const switched = (id: string) => (agentIds.includes(id) ? agentIds.filter((each) => each !== id) : [...agentIds, id])
  const missing = !chosen.length ? 'Choose a skill first.' : !agentIds.length ? 'Choose who gets them.' : ''

  return (
    <>
      <p className={styles.about}>
        {count(skills.length, 'skill')}, {skills.filter(({ reviewed }) => reviewed).length} reviewed.
        {repository && <> <ExternalLink href={repository}>Open it on {new URL(repository).hostname}</ExternalLink></>}
      </p>
      <div className={styles.columns} data-open={shown ? '' : undefined}>
        <div className={styles.list}>
          <div className={styles.picks}>
            <button className={sessions.button} onClick={() => onTick(new Set(free.map(({ id }) => id)))}>SELECT ALL</button>
            <button className={sessions.button} onClick={() => onTick(new Set())}>SELECT NONE</button>
          </div>
          {staged.leftOut.length > 0 && (
            <details>
              <summary>{count(staged.leftOut.length, 'file')} left out</summary>
              <ul>{staged.leftOut.map(({ file, why }) => <li key={file}><code>{file}</code>: {LEFT_OUT[why]}</li>)}</ul>
            </details>
          )}
          <ul aria-label="Skills in this collection">
            {skills.map((skill) => {
              const taken = plan?.taken[skill.id]
              return (
                <li key={skill.id} data-current={skill.id === open || undefined}>
                  {taken || !skill.hash ? <span /> : (
                    <label className={styles.tick}>
                      <input type="checkbox" aria-label={`Choose ${skill.name}`} checked={ticked.has(skill.id)} onChange={({ target }) => {
                        const now = new Set(ticked)
                        if (target.checked) now.add(skill.id); else now.delete(skill.id)
                        onTick(now)
                      }} />
                    </label>
                  )}
                  <button id={`staged-${skill.id}`} aria-current={skill.id === open || undefined} onClick={() => onOpen(skill.id)}>
                    <b>{skill.name}</b>
                    <span className={styles.tags}>{taken && <span className={page.tag} title={TAKEN[taken][1]}>{TAKEN[taken][0]}</span>} <ReviewTag review={skill.reviewed ? 'reviewed' : 'never'} /></span>
                    <span className={styles.says}>{taken && taken !== 'same' ? TAKEN[taken][1] : skill.description || 'It doesn’t say what it is for.'}</span>
                    <span className={styles.figures}>
                      {skill.ratings.flagged && <span className={styles.warning}>flagged</span>}
                      {skill.facts.length > 0 ? <span className={page.facts}>{skill.facts.length} worth reading</span> : 'nothing found'}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
        <div className={styles.review} tabIndex={shown ? 0 : undefined} role={shown ? 'region' : undefined} aria-label={shown ? 'Review' : undefined}>
          {shown ? (
            <>
              <button className={`${sessions.button} ${styles.toList}`} onClick={() => { onOpen(undefined); requestAnimationFrame(() => document.getElementById(`staged-${shown.id}`)?.focus()) }}>ALL {skills.length} SKILLS</button>
              <StagedSkillView key={shown.id} staged={staged} skill={shown} onReviewed={onReviewed}>
                {next && <button className={sessions.button} onClick={() => onOpen(next.id)}>NEXT NOT REVIEWED</button>}
              </StagedSkillView>
            </>
          ) : <p className={sessions.dim}>Open a skill to read it. Tick those that you want.</p>}
        </div>
      </div>
      <div className={styles.bar} role="group" aria-label="Install">
        <p role="status"><b>{chosen.length} chosen</b>{unread > 0 && <span className={styles.warning}>{unread} not reviewed</span>}</p>
        <div role="group" aria-label="Who gets them" className={styles.who}>
          <span>For</span>
          {[...agents].map(([id, look]) => (
            <button key={id} className={sessions.button} aria-pressed={agentIds.includes(id)} onClick={() => onAgents(switched(id))}>
              <b style={{ color: agentIds.includes(id) ? undefined : look.color }} aria-hidden="true"><AgentMark {...look} /></b> {look.name}
            </button>
          ))}
        </div>
        <label><span>In</span>
          <select value={placeId} onChange={(event) => onPlace(event.target.value)}>
            {places.map(({ id, name, dir }) => <option key={id} value={id}>{dir ? name : 'EVERYWHERE'}</option>)}
          </select>
        </label>
        <button className={`${sessions.button} ${styles.main}`} aria-disabled={Boolean(missing)} aria-describedby={missing ? 'install-missing' : undefined} onClick={() => { if (!missing) onInstall() }}>
          INSTALL {chosen.length ? count(chosen.length, 'SKILL').toUpperCase() : ''}
        </button>
        {missing && <small id="install-missing">{missing}</small>}
      </div>
    </>
  )
}
