import type { SessionLink } from '../../../core/api'
import { contextShare } from '../../../core/format'
import type { Session } from '../../../core/merge'
import type { RainLayout } from '../../../core/rain-layout'
import { sessionLink, type StreamGroup } from '../../../core/workload'
import { stateOf, doingOf, PLACES, STATES, DOINGS } from '../../../core/marks'
import { bar } from '../../ascii/text'
import type { PickedStream } from '../../rain/RainWall'
import { AgentMark } from '../../shell/AgentMark'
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
        <p><b>Each group is one session, and its five streams are its agent, where it runs, its state, what it’s doing and how full its context is.</b></p>
        <p className={styles.dim}>
          Fast means working now. The stream under the cup is longer when more context is used. The white rabbit, an upside-down R, hops through a session that waits for you. MARKS explains the others. Point at a group to read it.
          {layout === 'downpour' ? ' Click one for the block layout.' : ' Click one to open it. Escape goes back to the rain.'}
        </p>
      </aside>
    )
  }
  const used = contextShare(session.context)
  const state = stateOf(session)
  const doing = doingOf(session)
  const now = [session.stale ? `${session.status}, stale` : state ? STATES[state].toLowerCase() : session.status, session.where && PLACES[session.where].toLowerCase(),
    doing && doing !== 'nothing' && DOINGS[doing].toLowerCase()]
  const platforms = session.platforms.map((id) => plugins?.find((plugin) => plugin.id === id)?.name ?? id)
  return (
    <aside className={styles.decoded} aria-label="Decoded session">
      <p className={styles.what}><b style={{ color: agent?.color }} aria-hidden="true"><AgentMark {...agent} /></b> <b>{session.displayTitle}</b></p>
      <p className={styles.dim}>
        {[...now, platforms.join(' and '), session.repository].filter(Boolean).join(' · ')}
        {used && <> · <i aria-hidden="true">{bar(used.share, 8)}</i> {used.text} of context</>}
      </p>
      <div className={styles.links}>
        {group.parts.map((part) => (
          <button key={part.id} className={styles.button} aria-pressed={picked?.stream === part.id} onClick={() => onOpen(sessionLink(group, part))}>
            {part.label}
          </button>
        ))}
      </div>
    </aside>
  )
}
