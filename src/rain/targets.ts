import { createContext, useContext, useLayoutEffect } from 'react'
import type { StreamTarget } from './engine'
import styles from './Rain.module.css'

export interface Loaded {
  targets: StreamTarget[]
  /** False while the screen waits for data. */
  ready: boolean
  /** False for a screen that shows its streams itself. */
  strip: boolean
}

/** Set by the RainLayer around a screen. */
export const TargetsContext = createContext<(loaded: Loaded | null) => void>(() => {})

/** Rains over the screen again. Pass `ready: false` to useStreamTargets in the same step, then true to end it. Set by the RainLayer around it. */
export const RainAgainContext = createContext<() => void>(() => {})

/**
 * Every screen calls this once, with what its streams link to. The rain keeps falling until `ready`,
 * so a screen that waits for data passes false until it has some. `targets` must be the same array
 * until they change.
 */
export function useStreamTargets(targets: StreamTarget[], { ready = true, strip = true }: Partial<Omit<Loaded, 'targets'>> = {}): void {
  const register = useContext(TargetsContext)
  useLayoutEffect(() => {
    register({ targets, ready, strip })
    return () => register(null)
  }, [register, targets, ready, strip])
}

/** Streams that lead to the sections of a screen, by element id. Call it outside the component. */
export const sectionTargets = (sections: Record<string, string>): StreamTarget[] =>
  Object.entries(sections).map(([id, label]) => ({ id, label, weight: 1, speed: 0.5, activate: () => goToSection(id) }))

/** Scrolls to an element, focuses it and flashes it. False when it isn't there. */
export function goToSection(id: string): boolean {
  const section = document.getElementById(id)
  if (!section) return false
  section.tabIndex = -1
  section.scrollIntoView({ block: 'start' })
  section.focus({ preventScroll: true })
  section.classList.remove(styles.flash)
  // Reading a size makes the browser notice the class was gone, so the flash can play again.
  void section.offsetWidth
  section.classList.add(styles.flash)
  section.addEventListener('animationend', () => section.classList.remove(styles.flash), { once: true })
  return true
}
