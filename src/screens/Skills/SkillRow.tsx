import { formatTokens } from '../../../core/format'
import type { Skill } from '../../../core/skills'
import { AgentMark } from '../../shell/AgentMark'
import type { AgentLook } from '../../shell/usePlugins'
import styles from './Skills.module.css'
import { count, REVIEW, sourceOf } from './words'

export const ReviewTag = ({ review }: Pick<Skill, 'review'>) => <span className={styles.tag} data-review={review}>{REVIEW[review]}</span>

export const NotLoadedTag = ({ notLoaded }: Pick<Skill, 'notLoaded'>) => notLoaded !== undefined && <span className={styles.tag} data-loaded="no">NOT LOADED</span>

/** The other agents that load the same skill. */
export const With = ({ others }: { others: AgentLook[] }) => others.length > 0 && (
  <span>with {others.map((agent, n) => (
    <span key={agent.name}>{n > 0 && ' and '}<b style={{ color: agent.color }} aria-hidden="true"><AgentMark {...agent} /></b> {agent.name}</span>
  ))}</span>
)

export function SkillRow({ id, skill, placeDir, others, used, onOpen }: {
  id: string
  skill: Skill
  placeDir?: string
  others: AgentLook[]
  /** How many sessions used it. */
  used: number
  onOpen(): void
}) {
  const source = sourceOf(skill, placeDir)
  return (
    <li>
      <button id={id} className={styles.row} onClick={onOpen}>
        <b className={styles.name}>{skill.name}</b>
        <span className={styles.from}>{source}{source && others.length > 0 && ', '}<With others={others} /></span>
        <span className={styles.state}><NotLoadedTag notLoaded={skill.notLoaded} /> <ReviewTag review={skill.review} /></span>
        <span className={styles.about}>{skill.description || 'It doesn’t say what it is for.'}</span>
        <span className={styles.figures}>
          {skill.facts !== 0 && <span className={styles.facts}>{skill.facts === null ? 'couldn’t be checked' : `${skill.facts} worth reading`}</span>}
          {used > 0 && <span>used in {count(used, 'session')}</span>}
          <span>{formatTokens(skill.estimatedTokens)} tokens</span>
        </span>
      </button>
    </li>
  )
}
