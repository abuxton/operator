import type { SessionLink } from '../../../core/api'
import { contextShare } from '../../../core/format'
import type { Session } from '../../../core/merge'
import type { RainLayout } from '../../../core/rain-layout'
import { sessionLink, type StreamGroup } from '../../../core/workload'
import { bar } from '../../ascii/text'
import type { PickedStream } from '../../rain/RainWall'
import type { AgentLook, Plugins } from '../../shell/usePlugins'
import styles from './Rain.module.css'

/** What the pointed-at session is, in plain words, with a button for each of its streams. Always the same size. */
export function Decoded({ group, session, agent, plugins, picked, layout, onOpen }: {
  group?: StreamGroup
  session?: Session
  agent?: AgentLook
  plugins?: Plugins
  picked: PickedStream | null
  layout: RainLayout
  onOpen(link: SessionLink): void
}) {
  if (!group || !session) {
    return (
      <aside className={styles.decoded} aria-label="Decoded session">
        <p><b>Each group is one session, and each stream is one thing it is doing, or one thing about it.</b></p>
        <p className={styles.dim}>
          Fast means working now. A longer first stream means more context used. Point at a group to read it.
          {layout === 'downpour' ? ' Click one for the block layout.' : ' Click one to open it. Escape goes back to the rain.'}
        </p>
      </aside>
    )
  }
  const used = contextShare(session.context)
  const platforms = session.platforms.map((id) => plugins?.find((plugin) => plugin.id === id)?.name ?? id)
  return (
    <aside className={styles.decoded} aria-label="Decoded session">
      <p className={styles.what}><b style={{ color: agent?.color }} aria-hidden="true">{agent?.sigil}</b> <b>{session.displayTitle}</b></p>
      <p className={styles.dim}>
        {[session.stale ? `${session.status}, stale` : session.status, platforms.join(' and '), session.repository].filter(Boolean).join(' · ')}
        {used && <> · <i aria-hidden="true">{bar(used.share, 8)}</i> {used.text} of context</>}
      </p>
      <div className={styles.links}>
        {group.streams.filter(({ kind }) => kind !== 'about').map((stream) => (
          <button key={stream.id} className={styles.button} aria-pressed={picked?.stream === stream.id} onClick={() => onOpen(sessionLink(group, stream))}>
            {stream.kind === 'main' ? 'Conversation' : stream.label}
          </button>
        ))}
      </div>
    </aside>
  )
}
