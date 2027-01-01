import { useContext, useMemo, useState } from 'react'
import { folderName, formatDate, formatDay, formatSessions } from '../../../core/format'
import type { Session } from '../../../core/merge'
import { activityGrid, addDays, byHour, byWeekday, inRange, localDay } from '../../../core/stats'
import { Meter, ScreenHeader } from '../../ascii/Ascii'
import { column } from '../../ascii/text'
import type { StreamTarget } from '../../rain/engine'
import { goToSection, sectionTargets, useStreamTargets } from '../../rain/targets'
import { NavigationContext } from '../../shell/navigation-context'
import { useLook } from '../../theme/look'
import { AgentFilters } from '../AgentFilters'
import counts from '../Counts.module.css'
import { NoSessions } from '../NoSessions'
import screen from '../Screen.module.css'
import { Folded } from '../Sessions/detail/Folded'
import { Sigil } from '../Sessions/SessionRow'
import sessionStyles from '../Sessions/Sessions.module.css'
import { useCounted } from '../useCounted'
import styles from './Activity.module.css'
import { Heatmap } from './Heatmap'

const WEEKS = 52
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const EMPTY_TARGETS = sectionTargets({ calendar: 'Activity' })

export default function Activity() {
  const { ready, plugins, agents, onDisk, history, any, counted, filter, setFilter, today } = useCounted()
  const goTo = useContext(NavigationContext)
  const { accessible } = useLook()
  const [picked, setPicked] = useState<string>()

  const days = useMemo(() => activityGrid(counted, WEEKS, today), [counted, today])
  // Until a day is chosen, the latest one with anything in it.
  const chosen = picked ?? days.filter(({ count }) => count).at(-1)?.date ?? today
  const sessions = useMemo(() => inRange(counted, { from: chosen, to: chosen })
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)), [counted, chosen])
  const listed = useMemo(() => new Map(onDisk.map((session): [string, Session] => [session.key, session])), [onDisk])

  const range = useMemo(() => ({ from: days[0].date, to: today }), [days, today])
  const hours = useMemo(() => byHour(counted, range), [counted, range])
  const weekdays = useMemo(() => byWeekday(counted, range), [counted, range])

  const targets = useMemo((): StreamTarget[] => {
    const recent = days.filter(({ date, count }) => count && date > addDays(today, -28))
    return recent.length ? recent.map(({ date, count, level }) => ({
      id: `day-${date}`,
      label: `${formatDay(date)}, ${formatSessions(count)}`,
      weight: level / 4,
      speed: 0.5,
      activate: () => { setPicked(date); goToSection('day') },
    })) : EMPTY_TARGETS
  }, [days, today])
  useStreamTargets(targets, { ready })

  return (
    <div className={screen.screen}>
      <ScreenHeader label="ACTIVITY" solid="pulse">When your agents have been busy.</ScreenHeader>
      {!ready && <p className={screen.dim}>Counting days…</p>}
      {ready && !any && <NoSessions plugins={plugins} />}
      {ready && any && (
        <>
          <div className={sessionStyles.filters} role="group" aria-label="What to count">
            <AgentFilters filter={filter} plugins={plugins} onChange={setFilter} />
            {(filter.agent || filter.platform) && !counted.length && (
              <button className={sessionStyles.button} onClick={() => setFilter({ agent: '', platform: '' })}>CLEAR FILTERS</button>
            )}
          </div>
          <section id="calendar">
            <h2>The last {WEEKS} weeks</h2>
            {history && <p className={screen.dim}>Operator has kept count since {formatDate(localDay(history.began))}. Days before that show what was still on disk.</p>}
            <Heatmap days={days} chosen={chosen} onChoose={setPicked} />
          </section>

          <section id="day" className={styles.list}>
            <h2><span role="status">{formatDay(chosen)}, {formatSessions(sessions.length)}</span></h2>
            <Folded key={chosen} items={sessions} limit={20}>
              {({ key, agent, cwd }) => {
                const session = listed.get(key)
                const place = folderName(cwd) ?? 'no folder'
                const look = agents.get(agent)
                return (
                  <li key={key}>
                    {session ? (
                      <button className={styles.session} onClick={() => goTo('sessions', { key })}>
                        <Sigil agent={look} /><span className={styles.title}>{session.displayTitle}</span>
                        <span className={styles.place}>{place}</span>
                      </button>
                    ) : (
                      <div className={styles.session}>
                        <Sigil agent={look} /><span className={styles.title}>{look?.name ?? agent} in {place}</span>
                        <span className={styles.place}><span className={sessionStyles.badge}>NO LONGER ON DISK</span></span>
                      </div>
                    )}
                  </li>
                )
              }}
            </Folded>
          </section>

          <div className={counts.pair}>
            <section id="hours">
              <h2>Started, by hour</h2>
              <ul className={styles.hours}>
                {hours.map((count, hour) => {
                  const label = `${String(hour).padStart(2, '0')}:00, ${formatSessions(count)}`
                  return (
                    <li key={hour} title={label} data-none={!count}>
                      <span className={screen.hidden}>{label}</span>
                      <b aria-hidden="true">{column(count / Math.max(1, ...hours))}</b>
                      <span aria-hidden="true">{hour % 6 === 0 && String(hour).padStart(2, '0')}</span>
                    </li>
                  )
                })}
              </ul>
              {/* Otherwise a figure only shows while its bar is pointed at. */}
              {accessible && <p className={screen.dim} aria-hidden="true">{hours.flatMap((count, hour) => (count ? [`${String(hour).padStart(2, '0')}:00 ${count}`] : [])).join(' · ')}</p>}
            </section>
            <section id="weekdays">
              <h2>Active, by weekday</h2>
              <dl className={styles.week}>
                {weekdays.map((count, weekday) => (
                  <div key={weekday}>
                    <dt>{WEEKDAYS[weekday]}</dt>
                    <dd><i><Meter value={count / Math.max(1, ...weekdays)} width={16} /></i></dd>
                    <dd>{count}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
        </>
      )}
    </div>
  )
}
