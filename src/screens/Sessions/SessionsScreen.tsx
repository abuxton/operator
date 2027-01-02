import { useContext, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { Session } from '../../../core/merge'
import { filterSessions, NO_FILTER, pinnedFirst, tagsOf, type SessionFilter } from '../../../core/session-filter'
import { ScreenHeader } from '../../ascii/Ascii'
import type { StreamTarget } from '../../rain/engine'
import { sectionTargets, useStreamTargets } from '../../rain/targets'
import { LinkContext } from '../../shell/navigation-context'
import { useSettings } from '../../shell/settings-context'
import { useNow } from '../../shell/useNow'
import { useAgentLooks, haveAnswered, startAgentOf, usePlugins } from '../../shell/usePlugins'
import { useSessions } from '../../shell/useSessions'
import screen from '../Screen.module.css'
import { NoSessions } from '../NoSessions'
import { SessionDetail } from './detail/SessionDetail'
import { Filters } from './Filters'
import { SessionRow } from './SessionRow'
import styles from './Sessions.module.css'

const PER_PAGE = 20
const DAY = 24 * 60 * 60_000
const SPEED: Record<Session['status'], number> = { running: 0.9, idle: 0.4, ended: 0.1, unknown: 0.1 }
const NONE: Session[] = []
const EMPTY_TARGETS = sectionTargets({ none: 'No sessions' })

export default function SessionsScreen() {
  const sessions = useSessions()
  const plugins = usePlugins()?.plugins
  const { settings } = useSettings()
  const now = useNow()
  // Until the person changes it, the one from Settings.
  const [changed, setFilter] = useState<SessionFilter | null>(null)
  const startAgent = startAgentOf(settings, plugins)
  const filter = useMemo(() => changed ?? { ...NO_FILTER, agent: startAgent }, [changed, startAgent])
  const [page, setPage] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const [chosen, setChosen] = useState<Session | null>(null)
  const link = useContext(LinkContext)
  const [anchor, setAnchor] = useState<string>()
  // A link waits for the first list, and is followed once.
  const followed = useRef<typeof link>(null)
  useEffect(() => {
    if (!link || !sessions || followed.current === link) return
    followed.current = link
    if ('skill' in link) {
      setFilter({ ...NO_FILTER, skill: { agent: link.agent, name: link.skill, pluginName: link.pluginName } })
      return
    }
    const session = sessions.find(({ key }) => key === link.key)
    if (!session) return
    setFilter(NO_FILTER)
    setChosen(session)
    setAnchor(link.anchor)
  }, [link, sessions])

  const all = sessions ?? NONE
  const matching = useMemo(() => pinnedFirst(filterSessions(all, filter)), [all, filter])
  const archived = useMemo(() => filterSessions(all, { ...filter, archived: true }).length, [all, filter])
  const hidden = all.filter((session) => session.archived).length
  const tags = useMemo(() => tagsOf(all), [all])
  const pages = Math.max(1, Math.ceil(matching.length / PER_PAGE))
  const current = Math.min(page, pages - 1)
  const visible = useMemo(() => matching.slice(current * PER_PAGE, (current + 1) * PER_PAGE), [matching, current])

  const agents = useAgentLooks(plugins)
  const ready = plugins !== undefined && sessions !== null && (all.length > 0 || haveAnswered(plugins))

  const targets = useMemo((): StreamTarget[] => (visible.length ? visible.map((session) => ({
    id: session.key,
    label: session.displayTitle,
    // From 1 just now down to 0.2 a week ago.
    weight: Math.max(0.2, 1 - Math.max(0, Date.now() - Date.parse(session.updatedAt)) / (7 * DAY)),
    speed: SPEED[session.status],
    accent: agents.get(session.agent)?.color,
    glyphs: agents.get(session.agent)?.glyphs,
    activate: () => { setAnchor(undefined); setChosen(session) },
  })) : EMPTY_TARGETS), [visible, agents])
  useStreamTargets(targets, { ready })

  // The session as it is now, or as it was if it has gone since it was opened.
  const listed = chosen && all.find(({ key }) => key === chosen.key)
  const open = listed ?? chosen
  const show = (session: Session) => { setAnchor(undefined); setChosen(session) }
  const close = () => {
    setChosen(null)
    const row = open && document.getElementById(rowId(open.key))
    ;(row ?? list.current)?.focus()
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const { key, target } = event
    // In the search box, Escape first clears the text.
    const clearing = target instanceof HTMLInputElement && target.value !== ''
    if (key !== 'Escape' || !open || clearing) return
    event.preventDefault()
    close()
  }
  // The button for a page that isn't there stays focusable, so the keyboard doesn't lose its place.
  const pageButton = (label: string, to: number) => (
    <button className={styles.button} aria-disabled={to < 0 || to >= pages}
      onClick={() => { if (to >= 0 && to < pages) setPage(to) }}>{label}</button>
  )
  const change = (next: SessionFilter) => { setFilter(next); setPage(0) }
  const running = all.filter(({ status }) => status === 'running').length

  return (
    <div className={`${screen.screen} ${styles.wide}`} onKeyDown={onKeyDown}>
      <ScreenHeader label="SESSIONS" solid="screen">{running} running · {all.length - hidden} all{hidden > 0 && ` · ${hidden} archived`}</ScreenHeader>
      {!ready && <p className={screen.dim}>Looking for sessions…</p>}
      {ready && !all.length && <NoSessions plugins={plugins} />}
      {ready && all.length > 0 && (
        <>
          <Filters filter={filter} plugins={plugins} tags={tags} archived={hidden ? archived : null} onChange={change} />
          <p className={screen.spoken} aria-live="polite">{changed && `${matching.length} of ${filter.archived ? `${hidden} archived` : all.length - hidden} sessions match.`}</p>
          <div className={styles.layout} data-open={Boolean(open)}>
            {open && <SessionDetail key={`${open.key} ${anchor}`} session={open} gone={!listed} agent={agents.get(open.agent)} now={now} anchor={anchor} onClose={close} />}
            <div ref={list} className={styles.list} tabIndex={-1} data-list data-pane>
              {pages > 1 && (
                <nav className={styles.pages} aria-label="Pages">
                  {pageButton('NEWER', current - 1)}
                  <span>{current * PER_PAGE + 1} to {current * PER_PAGE + visible.length} of {matching.length}</span>
                  {pageButton('OLDER', current + 1)}
                </nav>
              )}
              {matching.length === 0 ? (
                <section id="none" className={styles.empty}>
                  <h2>Nothing matches</h2>
                  <button className={styles.button} onClick={() => change(NO_FILTER)}>CLEAR FILTERS</button>
                </section>
              ) : (
                <ul aria-label="Sessions" data-start>
                  {visible.map((session) => (
                    <SessionRow key={session.key} id={rowId(session.key)} session={session} agent={agents.get(session.agent)} now={now}
                      open={open?.key === session.key} onOpen={() => (open?.key === session.key ? close() : show(session))} />
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

const rowId = (key: string) => `row-${key}`
