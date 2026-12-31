import { useLayoutEffect, useRef } from 'react'
import { onFrame } from '../rain/loop'
import { useLook } from '../theme/look'
import styles from './Ascii.module.css'
import { renderSwitchboard, SETTLED_MS } from './cord-board'

const LAYERS = ['panel', 'cords', 'lamps'] as const

/** The switchboard at start-up. Its plugs go in once, or are in already when nothing may move. Decoration only. */
export function Switchboard({ agents }: { agents: string[] }) {
  const { moving } = useLook()
  const element = useRef<HTMLDivElement>(null)
  const time = useRef(0)
  // The agents arrive a moment after the start-up begins. The time is kept, so that doesn't start it over.
  const names = agents.join('\n')

  // A layout effect, because its cleanup runs before the element goes away. A frame in between would find nothing to draw on.
  useLayoutEffect(() => {
    const draw = () => {
      const board = renderSwitchboard(time.current, names ? names.split('\n') : [])
      LAYERS.forEach((layer, i) => { element.current!.children[i].textContent = board[layer] })
    }
    if (!moving) time.current = SETTLED_MS
    draw()
    if (!moving) return
    return onFrame((dt) => {
      time.current += dt
      draw()
    })
  }, [moving, names])

  return (
    <div ref={element} className={styles.switchboard} aria-hidden="true">
      {LAYERS.map((layer) => <pre key={layer} className={styles[layer]} />)}
    </div>
  )
}
