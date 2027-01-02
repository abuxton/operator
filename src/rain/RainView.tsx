import { useEffect, useRef, useState, type ComponentProps } from 'react'
import type { RainView as View } from '../../core/rain-layout'
import { useKeys } from '../shell/useKeys'
import { FullRain } from './FullRain'
import { RainWall, type Start } from './RainWall'

/** The home screen's rain at any of its three levels. Put it in a positioned element, which full-page rain covers. */
export function RainView({ view, onView, ...wall }: Omit<ComponentProps<typeof RainWall>, 'layout' | 'start' | 'onExpand'> & { view: View; onView(view: View): void }) {
  const full = view === 'full'
  const [start, setStart] = useState<Start | undefined>()
  const open = (to?: Start) => {
    setStart(to)
    onView('downpour')
  }
  /** Whether the keyboard was last on a session. Once the sessions have gone, the page can't tell. */
  const inside = useRef(false)
  useEffect(() => {
    const onFocus = ({ target }: FocusEvent) => { inside.current = (target as Element).matches('[data-stream], [data-parts] *') }
    const onPointerDown = () => { inside.current = false }
    document.addEventListener('focusin', onFocus)
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      document.removeEventListener('focusin', onFocus)
      document.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [])

  const some = wall.groups.length > 0
  const onArrow = (_: unknown, event: KeyboardEvent) => {
    if (!some) return
    event.preventDefault()
    open('first')
  }
  useKeys(full ? { sessions: onArrow, columns: onArrow, rabbit: () => open('waiting') } : {})
  // Enter too, from anywhere that has no use for it.
  useEffect(() => {
    if (!full || !some) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
      if ((event.target as Element).closest('button, a, input, select, textarea, dialog') || document.querySelector('dialog:modal')) return
      // Or the same press would go on to the session that gets the focus.
      event.preventDefault()
      open('first')
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  return (
    <>
      {view !== 'full' && <RainWall {...wall} layout={view} start={start} onExpand={() => onView('monitors')} />}
      <FullRain shown={full} groups={wall.groups} agents={wall.agents} takeFocus={inside.current} onFollow={wall.onOpen} onCost={wall.onCost} onOpen={(byKeyboard) => open(byKeyboard ? 'first' : undefined)} />
    </>
  )
}
