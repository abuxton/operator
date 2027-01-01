import type { Ratings as Rated } from '../../../../core/staging'
import { ExternalLink } from '../../../shell/ExternalLink'
import sessions from '../../Sessions/Sessions.module.css'
import { NOT_CHECKED } from '../words'
import styles from './Install.module.css'

/** What others said about a skill, in their words. Operator adds no verdict of its own. */
export function Ratings({ ratings }: { ratings: Rated }) {
  return (
    <section id="skill-ratings">
      <h3>Security ratings</h3>
      {ratings.flagged && <p className={styles.warning}>At least one of them flagged it.</p>}
      {ratings.state === 'rated' ? (
        <>
          <dl>{ratings.by.map(({ name, result, summary, link }) => (
            <div key={name}><dt>{name}</dt><dd>{result}{summary && `: ${summary}`}{link && <> <ExternalLink href={link}>Its report</ExternalLink></>}</dd></div>
          ))}</dl>
          <p className={sessions.dim}>From skills.sh. They can be older than the files below.</p>
        </>
      ) : ratings.state === 'none' ? <p>No ratings came back. That says nothing about the skill.</p>
        : <p>Nobody checked it. {ratings.why && NOT_CHECKED[ratings.why]}</p>}
    </section>
  )
}
