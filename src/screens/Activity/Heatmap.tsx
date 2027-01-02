import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { formatDay, formatSessions, formatShortDay } from '../../../core/format'
import { addDays, type ActiveDay } from '../../../core/stats'
import styles from './Activity.module.css'

/** Told apart by their shape, so the levels don't depend on colour. */
const MARKS = ['·', '░', '▒', '▓', '█']
const WEEKDAYS = ['Mon', '', 'Wed', '', 'Fri', '', '']
const STEPS: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }

/** One character per day, a column per week. Arrow keys move by day and by week, and out of it at its edges. */
export function Heatmap({ days, chosen, onChoose }: { days: ActiveDay[]; chosen: string; onChoose(date: string): void }) {
  const [at, setAt] = useState<string>()
  // One stop for the Tab key. The day it was on can have left the map at midnight.
  const stop = [at, chosen].find((date) => days.some((day) => day.date === date)) ?? days[days.length - 1].date
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => { scroller.current!.scrollLeft = scroller.current!.scrollWidth }, [])

  const onKeyDown = (event: KeyboardEvent) => {
    const to = event.key === 'Home' ? days[0].date : event.key === 'End' ? days[days.length - 1].date
      : STEPS[event.key] ? addDays(stop, STEPS[event.key]) : undefined
    const button = to && buttons.current.get(to)
    if (!button || event.metaKey || event.ctrlKey || event.altKey) return
    // The next day is at the other end of the column beside it, so here up and down go on to what is above and below.
    const row = days.findIndex(({ date }) => date === stop) % 7
    if ((event.key === 'ArrowUp' && row === 0) || (event.key === 'ArrowDown' && row === 6)) return
    event.preventDefault()
    button.focus()
  }

  // A month is named above the first week that begins in it.
  const mondays = days.filter((_, index) => index % 7 === 0)
  const begins = (week: number) => mondays[week]?.date.slice(0, 7) !== mondays[week - 1]?.date.slice(0, 7)
  // The first needs room for its name before the next.
  const months = mondays.map(({ date }, week) => (begins(week) && (week || !(begins(1) || begins(2))) ? formatShortDay(date).split(' ')[1] : ''))

  return (
    <div className={styles.map}>
      <div className={styles.weekdays} aria-hidden="true">{WEEKDAYS.map((name, index) => <span key={index}>{name}</span>)}</div>
      <div ref={scroller} className={styles.scroll}>
        <div className={styles.months} aria-hidden="true">{months.map((name, week) => <span key={week}>{name}</span>)}</div>
        <div role="group" aria-label="Sessions per day" className={styles.days} onKeyDown={onKeyDown}>
          {days.map(({ date, count, level }) => {
            const label = `${formatDay(date)}, ${formatSessions(count)}`
            return (
              <button key={date} ref={(button) => { if (button) buttons.current.set(date, button); else buttons.current.delete(date) }}
                data-level={level} aria-label={label} title={label} aria-pressed={date === chosen} tabIndex={date === stop ? 0 : -1}
                onFocus={() => setAt(date)} onClick={() => onChoose(date)}>{MARKS[level]}</button>
            )
          })}
        </div>
      </div>
      <p className={styles.key} aria-hidden="true">fewer {MARKS.map((mark, level) => <b key={mark} data-level={level}>{mark}</b>)} more</p>
    </div>
  )
}
