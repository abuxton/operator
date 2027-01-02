import { useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { RAIN_LAYOUTS, type RainView } from '../../../core/rain-layout'
import styles from './Rain.module.css'

interface Control { label: string; /** Left out for one that does something once. */ on?: boolean; act(): void }

/** What the rain can be told to do, at the top of the help. One stop for the Tab key: left and right go from one to the next. */
export function Controls({ into, layout, full, screens, onLayout, onRefresh, onScreens }: {
  into: HTMLElement
  layout: RainView
  /** Whether rain may fall on over the whole page. */
  full: boolean
  /** Whether every screen is in use. Left out when there is only one. */
  screens?: boolean
  onLayout(layout: RainView): void
  onRefresh(): void
  onScreens(all: boolean): void
}) {
  const [at, setAt] = useState(0)
  const controls: Control[] = [
    ...(full ? [{ label: 'FULL RAIN', on: layout === 'full', act: () => onLayout('full') }] : []),
    ...RAIN_LAYOUTS.map((each) => ({ label: each.toUpperCase(), on: layout === each, act: () => onLayout(each) })),
    ...(screens === undefined ? [] : [{ label: 'ALL SCREENS', on: screens, act: () => onScreens(!screens) }]),
    { label: 'REFRESH', act: onRefresh },
  ]
  const stop = Math.min(at, controls.length - 1)
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!by || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
    // Or the rain would be steered too.
    event.preventDefault()
    event.currentTarget.querySelectorAll('button')[(stop + by + controls.length) % controls.length].focus()
  }

  return createPortal(
    <section>
      <h3>Controls</h3>
      <div role="toolbar" aria-label="Controls of the rain" className={styles.controls} onKeyDown={onKeyDown}>
        {controls.map(({ label, on, act }, index) => (
          <button key={label} className={styles.button} aria-pressed={on} tabIndex={index === stop ? 0 : -1} onFocus={() => setAt(index)} onClick={act}>{label}</button>
        ))}
      </div>
    </section>, into)
}
