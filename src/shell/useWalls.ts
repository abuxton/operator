import { useEffect, useState } from 'react'
import type { Walls } from '../../core/api'
import { MAIN_SCREEN } from '../../core/rain-walls'

/** The screens the rain is on, or null until they are known. */
export function useWalls(): Walls | null {
  const [walls, setWalls] = useState<Walls | null>(null)
  useEffect(() => {
    let latest = 0
    let open = true
    const load = () => {
      const mine = ++latest
      void window.operator.walls.get().then((next) => { if (open && mine === latest) setWalls(next) }, console.error)
    }
    load()
    const stop = window.operator.on('walls.changed', load)
    return () => { open = false; stop() }
  }, [])
  return walls
}

/** Whether a session is this window's to show. One that isn't shared out yet waits in the main window. */
export const isOn = (walls: Walls, screen: string, key: string): boolean => (walls.shares[key] ?? MAIN_SCREEN) === screen
