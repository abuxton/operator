import { useEffect, useRef, type RefObject } from 'react'

/** Whether a mouse really moved. A layout that changes under a resting pointer isn't someone pointing at something. */
export const isPointing = ({ pointerType, movementX, movementY }: Pick<PointerEvent, 'pointerType' | 'movementX' | 'movementY'>): boolean =>
  pointerType === 'mouse' && (movementX !== 0 || movementY !== 0)

/** Calls `letGo` when the mouse moves outside the returned element, or out of the window. */
export function useLetGo<T extends HTMLElement>(letGo: () => void): RefObject<T> {
  const element = useRef<T>(null)
  const latest = useRef(letGo)
  latest.current = letGo
  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      if (isPointing(event) && element.current && !element.current.contains(event.target as Node)) latest.current()
    }
    const onLeave = () => latest.current()
    window.addEventListener('pointermove', onMove)
    document.documentElement.addEventListener('mouseleave', onLeave)
    return () => {
      window.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('mouseleave', onLeave)
    }
  }, [])
  return element
}
