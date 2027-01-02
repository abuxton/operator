import { useCallback, useEffect, useRef, type RefObject } from 'react'
import { nextSpot, type Spot, type Way } from '../../core/arrows'
import { pressOf } from '../../core/keys'
import { isTyping, MAC } from './useKeys'

const CONTROLS = 'a[href], button, input, select, textarea, summary, [tabindex="0"]'
/** Parts of a screen that up and down stay in. */
const PANES = 'nav, aside, [data-pane]'
/** How much is shown past what has the focus, so that the next thing is in sight too. */
const AHEAD = 80
const SCROLL = 60

const isReachable = (element: HTMLElement) =>
  element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length > 0 && element.checkVisibility({ visibilityProperty: true })

const scrolls = (element: Element) => element.scrollHeight > element.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(element).overflowY)
/** What moves when this element scrolls up or down. */
function scrollerOf(element: Element | null): Element | null {
  for (let each = element; each && each !== document.body; each = each.parentElement) if (scrolls(each)) return each
  return null
}
const roomIn = (scroller: Element, way: Way) =>
  way === 'up' ? scroller.scrollTop : way === 'down' ? scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop : 0

/** Whether the press belongs to the field that has the focus. Up and down leave a field of one line, a slider and a list. */
function keeps(field: Element, way: Way): boolean {
  if (field instanceof HTMLInputElement && field.type === 'range') return way === 'left' || way === 'right'
  // While its choices are open.
  if (field instanceof HTMLSelectElement) return field.matches(':open')
  const text = field instanceof HTMLTextAreaElement || (field instanceof HTMLInputElement && isTyping(field))
  if (!text || (field instanceof HTMLInputElement && (way === 'up' || way === 'down'))) return false
  // From the end of the text there is nowhere else to go.
  const { selectionStart, selectionEnd, value } = field
  if (selectionStart !== selectionEnd) return true
  return way === 'up' || way === 'left' ? selectionStart !== 0 : selectionEnd !== value.length
}

/**
 * The arrow keys go through what is on the screen, from anywhere in the window. Escape or a mouse click lets go of
 * them, and then they scroll. Tab, or opening a screen, takes them up again.
 *
 * The rain has its own, and so has a part that answers the press itself. Someone who came to a field by Tab or by mouse
 * finds its arrow keys as they always are. Only who came by arrow key can leave it by one.
 */
export function useArrows({ main, screen }: { main: RefObject<HTMLElement>; screen: string }): { take(): void } {
  /** `steering` once an arrow key has moved the focus. */
  const state = useRef<'ready' | 'steering' | 'released'>('ready')
  const take = useCallback(() => { if (state.current === 'released') state.current = 'ready' }, [])
  useEffect(() => { state.current = 'ready' }, [screen])

  /** A screen that was opened by mouse leaves the focus in the sidebar, where nobody is steering. */
  const byMouse = useRef(false)
  useEffect(() => {
    const onPointerDown = () => {
      state.current = 'released'
      byMouse.current = true
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => window.removeEventListener('pointerdown', onPointerDown, true)
  }, [])

  useEffect(() => {
    if (screen === 'rain') return
    /** Where the arrows were on the screen, to come back to from the sidebar. */
    let last: HTMLElement | null = null

    const go = (element: HTMLElement) => {
      state.current = 'steering'
      byMouse.current = false
      element.focus({ preventScroll: true })
      element.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      const scroller = scrollerOf(element.parentElement)
      if (!scroller) return
      const [box, view] = [element.getBoundingClientRect(), scroller.getBoundingClientRect()]
      const [above, below] = [box.top - view.top - AHEAD, view.bottom - box.bottom - AHEAD]
      // For one that is higher than the view, its start counts.
      if (above < 0) scroller.scrollTop += above
      else if (below < 0) scroller.scrollTop += Math.min(-below, above)
    }

    const move = (way: Way): boolean => {
      const content = main.current!
      const sidebar = document.querySelector<HTMLElement>('nav[data-sidebar]')
      const active = document.activeElement as HTMLElement
      const inSidebar = Boolean(sidebar?.contains(active)) && !byMouse.current
      const area = inSidebar ? sidebar! : content
      const controls = [...area.querySelectorAll<HTMLElement>(CONTROLS)].filter(isReachable)

      const enter = () => {
        const start = last?.isConnected && isReachable(last) ? last
          : [content.querySelector('[data-start]'), content.querySelector('[data-scroll]')]
            .flatMap((part) => (part ? controlsIn(part) : []))[0]
        if (start) go(start)
        return Boolean(start)
      }
      const controlsIn = (part: Element) => [...part.querySelectorAll<HTMLElement>(CONTROLS)].filter(isReachable)
      // The scroller has the focus after the arrows were let go of.
      if (!inSidebar && (active === content || active.matches('[data-scroll]') || !content.contains(active))) return enter()

      // A part that scrolls by itself does so to its end.
      if (active.tabIndex >= 0 && scrolls(active) && roomIn(active, way) > 1) return false

      const paneOf = (element: Element) => element.closest(PANES)
      const spotOf = (element: Element): Spot => ({ box: element.getBoundingClientRect(), pane: paneOf(element) })
      const from = spotOf(active)
      // A heading or a part of the screen that was gone to: what is in it comes next.
      if (active.tabIndex < 0) from.box = { ...boxOf(from), bottom: from.box.top, top: from.box.top }
      const scroller = scrollerOf(active.parentElement)
      const view = scroller?.getBoundingClientRect()
      // Go on from what is in sight, when the focus was scrolled away.
      if (view && way === 'down' && from.box.bottom < view.top) from.box = { ...boxOf(from), top: view.top, bottom: view.top }
      if (view && way === 'up' && from.box.top > view.bottom) from.box = { ...boxOf(from), top: view.bottom, bottom: view.bottom }

      const others = controls.filter((element) => element !== active && !element.contains(active))
      const next = others[nextSpot(from, others.map(spotOf), way)]
      if (next) {
        // What stands between is there to be read.
        const box = next.getBoundingClientRect()
        const far = view && (scroller!.contains(next) ? (way === 'down' ? box.top > view.bottom + AHEAD : way === 'up' && box.bottom < view.top - AHEAD)
          : roomIn(scroller!, way) > 1)
        if (!far) go(next)
        else scroller!.scrollTop += way === 'down' ? SCROLL : -SCROLL
        return true
      }
      if (scroller && roomIn(scroller, way) > 1) {
        scroller.scrollTop += way === 'down' ? SCROLL : -SCROLL
        return true
      }
      // Out of the screen into the sidebar, which is along the top in a narrow window, and back.
      if (!sidebar) return false
      const [here, there] = [area, inSidebar ? content : sidebar].map((element) => element.getBoundingClientRect())
      const towards = { left: there.right <= here.left + 1, right: there.left >= here.right - 1, up: there.bottom <= here.top + 1, down: there.top >= here.bottom - 1 }[way]
      if (!towards) return false
      if (inSidebar) return enter()
      last = active
      const current = sidebar.querySelector<HTMLElement>('[aria-current]')
      if (current) go(current)
      return Boolean(current)
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Tab') {
        state.current = 'ready'
        byMouse.current = false
      }
      const target = event.target as HTMLElement
      if (document.querySelector('dialog:modal')) return
      if (event.key === 'Escape') {
        if (state.current !== 'steering' || (target instanceof HTMLInputElement && target.type === 'search' && target.value)) return
        // Everything else that Escape does comes first, such as closing what is open.
        setTimeout(() => {
          if (event.defaultPrevented) return
          state.current = 'released'
          // From here the arrows scroll.
          const scroller = main.current?.querySelector<HTMLElement>('[data-scroll]')
          if (!scroller) return
          scroller.tabIndex = -1
          scroller.addEventListener('blur', () => scroller.removeAttribute('tabindex'), { once: true })
          scroller.focus({ preventScroll: true })
        })
        return
      }
      if (event.defaultPrevented || event.isComposing) return
      if (event.key === 'Enter' && state.current === 'steering' && !event.repeat) {
        // Enter opens or switches whatever the arrows came to.
        if (target instanceof HTMLSelectElement) target.showPicker()
        else if (target instanceof HTMLInputElement && ['checkbox', 'color'].includes(target.type)) target.click()
        else return
        event.preventDefault()
        return
      }
      const pressed = pressOf(event, { mac: MAC, singleKeys: false })
      if (!pressed?.by || state.current === 'released' || target.closest?.('[data-arrows]')) return
      // The first arrow on a screen that still loads as rain ends the rain.
      if (!main.current?.querySelector('[data-rain="settled"], [data-ready="true"]')) return
      const way: Way = pressed.id === 'sessions' ? (pressed.by > 0 ? 'right' : 'left') : pressed.by > 0 ? 'down' : 'up'
      const own = isTyping(target) || (target instanceof HTMLInputElement && target.type === 'range')
      if (own && (state.current !== 'steering' || keeps(target, way))) return
      if (move(way)) event.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [screen, main])

  return { take }
}

const boxOf = ({ box: { left, right, top, bottom } }: Spot) => ({ left, right, top, bottom })
