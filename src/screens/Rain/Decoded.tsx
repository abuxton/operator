import type { ReactNode } from 'react'
import { contextShare } from '../../../core/format'
import type { Session } from '../../../core/merge'
import { streamLink, type StreamGroup } from '../../../core/workload'
import { stateOf, doingOf, PLACES, STATES, DOINGS } from '../../../core/marks'
import { bar } from '../../ascii/text'
import type { PickedStream } from '../../rain/RainWall'
import { AgentMark } from '../../shell/AgentMark'
import type { ScreenLink } from '../../shell/navigation-context'
import { useSettings } from '../../shell/settings-context'
import type { AgentLook, Plugins } from '../../shell/usePlugins'
import styles from './Rain.module.css'

/** What the pointed-at session is, in plain words, with a button for each of its streams. Always the same size. */
export function Decoded({ group, session, agent, plugins, picked, onOpen, children }: {
  group?: StreamGroup
  session?: Session
  agent?: AgentLook
  plugins?: Plugins
  picked: PickedStream | null
  onOpen(link: ScreenLink): void
  /** What to say of all sessions together while none is pointed at. */
  children: ReactNode
}) {
  const { settings } = useSettings()
  if (!group || !session) {
    return (
      <aside className={styles.decoded} aria-label="Decoded session">
        <p>{children}</p>
        <p className={styles.dim}>
          Point at a group to read it, or use the arrow keys. {settings.singleKeys ? 'Press ? for what it all means and for the controls.' : 'HELP has what it all means and the controls.'}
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
      <div className={styles.links} data-parts>
        {group.parts.map((part) => (
          <button key={part.id} className={styles.button} aria-pressed={picked?.stream === part.id} onClick={() => onOpen(streamLink(group, part))}>
            {part.label}
          </button>
        ))}
      </div>
    </aside>
  )
}
