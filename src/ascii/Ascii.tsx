import { useLayoutEffect, useRef } from 'react'
import { onFrame } from '../rain/loop'
import { useLook } from '../theme/look'
import styles from './Ascii.module.css'
import errorArt from './art/error.txt?raw'
import loadingArt from './art/loading.txt?raw'
import staleArt from './art/stale.txt?raw'
import { renderSolid, type SolidName } from './solids'
import { banner, bar } from './text'

const ART = { error: errorArt, loading: loadingArt, stale: staleArt }

/** A drawing from `art/`. Screen readers get `label` instead. */
export function Ascii({ art, label }: { art: keyof typeof ART; label: string }) {
  return (
    <div role="img" aria-label={label}>
      <pre className={styles.art} aria-hidden="true">{ART[art]}</pre>
    </div>
  )
}

/** Text in block letters. It is only decoration, so the element around it needs the word as its label. */
export const Banner = ({ text }: { text: string }) => <pre className={styles.banner} aria-hidden="true">{banner(text)}</pre>

/** A bar in characters. Each has a cell of its own, because the font that a system draws them with can be far wider than ours. Decoration only. */
export const Meter = ({ value, width }: { value: number; width: number }) =>
  <span className={styles.meter} aria-hidden="true">{[...bar(value, width)].map((cell, index) => <span key={index}>{cell}</span>)}</span>

const TURN_MS = 80

/** A solid model that turns while things may move. Decoration only. */
export function Solid({ name, columns = 34, rows = 16 }: { name: SolidName; columns?: number; rows?: number }) {
  const { moving } = useLook()
  const element = useRef<HTMLPreElement>(null)

  useLayoutEffect(() => {
    let time = 0
    let sinceDrawn = 0
    const draw = () => { element.current!.textContent = renderSolid(name, columns, rows, time) }
    draw()
    if (!moving) return
    return onFrame((dt) => {
      time += dt / 1000
      sinceDrawn += dt
      if (sinceDrawn < TURN_MS) return
      sinceDrawn = 0
      draw()
    })
  }, [name, columns, rows, moving])

  return <pre ref={element} className={styles.solid} aria-hidden="true" />
}

/** The top of every screen: its name in block letters, a line about it, and its solid. */
export function ScreenHeader({ label, solid, children }: { label: string; solid: SolidName; children: React.ReactNode }) {
  return (
    <header className={styles.header}>
      <div>
        <h1 aria-label={label}><Banner text={label} /></h1>
        <p>{children}</p>
      </div>
      <Solid name={solid} />
    </header>
  )
}
