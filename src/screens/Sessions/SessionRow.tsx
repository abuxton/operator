import type { Session } from '../../../core/merge'
import { contextShare, formatAgo, formatTokens } from '../../../core/format'
import { bar } from '../../ascii/text'
import styles from './Sessions.module.css'

export interface AgentLook { name: string; sigil: string; color: string }

const MARKS: Record<Session['status'], string> = { running: '▓', idle: '▒', ended: '░', unknown: '?' }

export const Status = ({ status }: Pick<Session, 'status'>) =>
  <span className={styles.status} data-status={status}><i aria-hidden="true">{MARKS[status]}</i> {status.toUpperCase()}</span>

export const Sigil = ({ agent }: { agent?: AgentLook }) =>
  <b className={styles.sigil} style={{ color: agent?.color }} title={agent?.name} role="img" aria-label={agent?.name}>{agent?.sigil ?? '?'}</b>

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
  const { displayTitle, repository, cwd, branch, badges, kind, status, updatedAt, stale, context } = session
  const used = contextShare(context)
  const tags = [...new Set([...(stale ? ['STALE'] : []), ...(kind === 'coding' ? [] : [kind.toUpperCase()]), ...badges])]
  return (
    <li>
      <button id={id} className={styles.row} aria-expanded={open} data-stale={stale} onClick={onOpen}>
        <Status status={status} />
        <Sigil agent={agent} />
        <span className={styles.title}>{displayTitle}</span>
        <span className={styles.where}>
          {[repository ?? folder(cwd) ?? 'no folder', branch].filter(Boolean).join(' · ')}
          {tags.map((tag) => <span key={tag} className={styles.badge} data-badge={tag}>{tag}</span>)}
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
