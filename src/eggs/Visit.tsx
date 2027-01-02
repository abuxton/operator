import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { SessionLink } from '../../core/api'
import { TITLE_HEIGHT, type Layout } from '../../core/rain-layout'
import { visitWords, type Visit as Visiting } from '../../core/rabbit'
import { RABBIT } from '../rain/icons'
import screen from '../screens/Screen.module.css'
import styles from './Visit.module.css'

interface Props {
  layout: Layout
  /** What a session is called, and its agent's colour. Null for one that isn't here. */
  about(key: string): { title: string; color?: string } | null
  moving: boolean
  onFollow(link: SessionLink): void
}

/**
 * The rabbit beside a session that is worth a look (core/rabbit.ts). It has the session's colour and says why it
 * came, because the white one in the rain means that a session can't go on without the person.
 */
export function Visit({ layout, about, moving, onFollow }: Props) {
  const [visit, setVisit] = useState<Visiting & { words: string } | null>(null)
  /** It doesn't go while someone is about to press it. */
  const [held, setHeld] = useState(false)
  const [over, setOver] = useState(false)
  useEffect(() => {
    let isHere = true
    const load = () => void window.operator.rabbit.visit().then((next) => {
      if (!isHere) return
      setOver(!next)
      if (next) setVisit({ ...next, words: visitWords(next, Date.now()) })
    }, console.error)
    load()
    const stop = window.operator.on('rabbit.changed', load)
    return () => { isHere = false; stop() }
  }, [])
  useEffect(() => {
    if (over && !held) setVisit(null)
  }, [over, held])

  const place = visit && layout.groups.find(({ key }) => key === visit.key)
  const known = visit && about(visit.key)
  const here = place && known ? { ...known, place, visit } : null
  const isGone = !here
  useEffect(() => { if (isGone) setHeld(false) }, [isGone])

  // In the middle of its session, but never past the edge of the rain.
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!box.current || !here) return
    const { clientWidth: width, clientHeight: height, parentElement } = box.current
    const { x, y, width: wide, height: tall } = here.place
    box.current.style.left = `${Math.max(0, Math.min(parentElement!.clientWidth - width, x + (wide - width) / 2))}px`
    box.current.style.top = `${Math.max(0, y + tall - TITLE_HEIGHT - height - 4)}px`
  })

  return (
    <>
      <p className={screen.spoken} role="status">{here && `${here.title}: ${here.visit.words.toLowerCase()}.`}</p>
      {here && (
        <div key={here.visit.key} ref={box} className={styles.visit} data-visit data-moving={moving}>
          <button aria-label={`${here.visit.words}: follow the rabbit to ${here.title}`} onClick={() => onFollow({ key: here.visit.key })}
            onFocus={() => setHeld(true)} onBlur={() => setHeld(false)} onPointerEnter={() => setHeld(true)}
            onPointerLeave={(event) => setHeld(event.currentTarget === document.activeElement)}>
            <b aria-hidden="true" style={{ color: here.color }}>{RABBIT}</b>{here.visit.words}
          </button>
        </div>
      )}
    </>
  )
}
