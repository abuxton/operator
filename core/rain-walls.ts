import type { Area } from './rain-layout'
import type { StreamGroup } from './workload'

/** The main window's id among the screens. */
export const MAIN_SCREEN = 'main'
export interface WallScreen { id: string; area: Area }

type Shared = Pick<StreamGroup, 'key' | 'status'>

/**
 * Gives every session one screen: session key to screen id. Running ones are spread evenly, and bigger screens
 * take more. A session stays where it was in `previous` while that screen exists, except to fill a screen that has none.
 */
export function shareSessions(groups: Shared[], screens: WallScreen[], previous: Map<string, string>): Map<string, string> {
  const shares = new Map<string, string>()
  if (!screens.length) return shares
  const loads = new Map(screens.map(({ id, area }) => [id, { id, space: Math.max(1, area.width * area.height), running: 0, all: 0 }]))
  const isRunning = ({ status }: Shared) => status === 'running'
  const place = (group: Shared, id: string) => {
    const from = loads.get(shares.get(group.key) ?? '')
    const change = (load: { running: number; all: number }, by: number) => {
      load.all += by
      if (isRunning(group)) load.running += by
    }
    if (from) change(from, -1)
    change(loads.get(id)!, 1)
    shares.set(group.key, id)
  }

  const waiting: Shared[] = []
  for (const group of groups) {
    const before = previous.get(group.key)
    if (before !== undefined && loads.has(before)) place(group, before)
    else waiting.push(group)
  }
  const empty = [...loads.values()].filter(({ all }) => !all)

  waiting.sort((a, b) => Number(isRunning(b)) - Number(isRunning(a)))
  for (const group of waiting) {
    const crowding = (load: { running: number; all: number; space: number }) =>
      [(isRunning(group) ? load.running + 1 : 0) / load.space, (load.all + 1) / load.space]
    const [best] = [...loads.values()].sort((a, b) => {
      const [[runningA, allA], [runningB, allB]] = [crowding(a), crowding(b)]
      return runningA - runningB || allA - allB
    })
    place(group, best.id)
  }

  // Fill a new screen from the fullest ones, running sessions first, until taking another would only swap places.
  for (const to of empty) {
    for (const count of ['running', 'all'] as const) {
      const movable = (group: Shared) => (count === 'running') === isRunning(group)
      for (;;) {
        const from = [...loads.values()].filter((load) => load !== to
          && (to[count] + 1) / to.space < load[count] / load.space
          && groups.some((group) => shares.get(group.key) === load.id && movable(group)))
          .sort((a, b) => b[count] / b.space - a[count] / a.space)[0]
        if (!from) break
        place(groups.find((group) => shares.get(group.key) === from.id && movable(group))!, to.id)
      }
    }
  }
  return shares
}
