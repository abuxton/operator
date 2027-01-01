import type { Session } from '../../../core/merge'
import { contextShare, formatAgo, formatTokens } from '../../../core/format'
import { bar } from '../../ascii/text'
import type { AgentLook } from '../../shell/usePlugins'
import { useFolderGone } from './detail/useReveal'
import styles from './Sessions.module.css'

const MARKS: Record<Session['status'], string> = { running: '▓', idle: '▒', ended: '░', unknown: '?' }

export const Status = ({ status }: Pick<Session, 'status'>) =>
  <span className={styles.status} data-status={status}><i aria-hidden="true">{MARKS[status]}</i> {status.toUpperCase()}</span>

export const Sigil = ({ agent }: { agent?: AgentLook }) =>
  <b className={styles.sigil} style={{ color: agent?.color }} aria-hidden="true">{agent?.sigil ?? '?'}</b>

/** The agent, where the session ran, and anything else its plugin says of it. */
export function Tags({ session: { stale, kind, badges }, agent }: { session: Session; agent?: AgentLook }) {
  const tags = [...new Set([...badges, ...(kind === 'coding' ? [] : [kind.toUpperCase()])])]
  return (
    <span className={styles.tags}>
      {stale && <span className={styles.badge} data-badge="STALE">STALE</span>}
      {agent && <span className={styles.badge} style={{ color: agent.color }}>{agent.name.toUpperCase()}</span>}
      {tags.map((tag) => <span key={tag} className={styles.badge}>{tag}</span>)}
    </span>
  )
}

const TAGS_IN_ROW = 3

/** The person's own tags, as many as a row has room for. */
function MyTags({ tags }: { tags: string[] }) {
  if (!tags.length) return null
  return (
    <span className={styles.myTags}>
      {tags.slice(0, TAGS_IN_ROW).map((tag) => <span key={tag} className={styles.mine}>#{tag}</span>)}
      {tags.length > TAGS_IN_ROW && <span>+{tags.length - TAGS_IN_ROW}</span>}
    </span>
  )
}

/** The last folder of a path. */
const folder = (cwd?: string) => cwd?.split(/[/\\]/).filter(Boolean).at(-1)

export function SessionRow({ id, session, agent, now, open, onOpen }: {
  id: string
  session: Session
  agent?: AgentLook
  now: number
  open: boolean
  onOpen(): void
}) {
  const { displayTitle, repository, cwd, branch, status, updatedAt, stale, context, meta } = session
  const used = contextShare(context)
  const folderGone = useFolderGone(session.key, updatedAt)
  return (
    <li>
      <button id={id} className={styles.row} aria-expanded={open} data-stale={stale} onClick={onOpen}>
        <Status status={status} />
        <Sigil agent={agent} />
        <span className={styles.title}>{displayTitle}</span>
        <span className={styles.where}>
          <span className={styles.place}>{[repository ?? folder(cwd) ?? 'no folder', branch].filter(Boolean).join(' · ')}</span>
          {folderGone && <span className={styles.gone}>(folder gone)</span>}
          {meta.pinned && <span className={styles.badge} data-badge="PINNED">PINNED</span>}
          <Tags session={session} agent={agent} />
          <MyTags tags={meta.tags} />
        </span>
        <span className={styles.context}>
          {used ? <><i aria-hidden="true">{bar(used.share, 8)}</i> <span aria-label={`${used.text} of context used`}>{used.text}</span></>
            : context && `${formatTokens(context.peak)} tokens`}
        </span>
        <span className={styles.ago}>{formatAgo(updatedAt, now)}</span>
      </button>
    </li>
  )
}
