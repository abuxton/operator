import type { Walls } from '../core/api'
import type { Area } from '../core/rain-layout'
import { MAIN_SCREEN, shareSessions } from '../core/rain-walls'
import type { SavedScreen } from '../core/settings'
import type { StreamGroup } from '../core/workload'

export interface Bounds extends Area { x: number; y: number }
/** One display. `bounds` is the part that windows may cover. */
export interface ScreenInfo { id: string; bounds: Bounds }

export interface WallWindow { setBounds(bounds: Bounds): void; close(): void }

/** Docking a laptop reports several changes at once. */
export const SETTLE_DISPLAYS_MS = 500

export interface WallManager {
  /** The main window is open. Opens the walls it had. */
  start(): void
  /** The main window is closing. Closes the walls, to open again with it. */
  stop(): void
  state(): Walls
  /** On: a wall on every screen the main window isn't on. */
  setEnabled(on: boolean): void
  /** Closes one wall, which then stays closed. */
  close(id: string): void
  /** A screen came, went or changed, or the main window moved. */
  screensChanged(): void
  sessionsChanged(): void
}

const same = (a: Bounds, b: Bounds) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height

/** Keeps a wall of rain on each screen the person asked for, and gives every session to one screen. */
export function createWallManager({ screens, mainScreen, mainArea, sessions, saved, save: keep, openWindow, onChange }: {
  screens(): ScreenInfo[]
  /** The id of the screen the main window is on, or null without one. */
  mainScreen(): string | null
  mainArea(): Area
  sessions(): Pick<StreamGroup, 'key' | 'status'>[]
  /**
   * The screens in use, the main window's own among them. So when the main window moves to a screen with a
   * wall, the wall takes the screen it left. Read once.
   */
  saved(): SavedScreen[]
  save(screens: SavedScreen[]): void
  openWindow(id: string, bounds: Bounds, onClosed: () => void): WallWindow
  onChange(): void
}): WallManager {
  let inUse = saved()
  const save = (next: SavedScreen[]) => { inUse = next; keep(next) }
  const walls = new Map<string, { screen: string; bounds: Bounds; window: WallWindow }>()
  let shares = new Map<string, string>()
  let running = false
  let opened = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let told = ''

  function state(): Walls {
    const covered = new Set([mainScreen(), ...[...walls.values()].map(({ screen }) => screen)])
    const all = screens()
    return {
      screens: all.length,
      spare: all.some(({ id }) => !covered.has(id)),
      open: [...walls.keys()],
      shares: Object.fromEntries(shares),
    }
  }

  function share(): void {
    const areas = [{ id: MAIN_SCREEN, area: mainArea() as Area }, ...[...walls].map(([id, { bounds }]) => ({ id, area: bounds }))]
    shares = shareSessions(sessions(), areas, shares)
    const text = JSON.stringify(state())
    if (text === told) return
    told = text
    onChange()
  }

  /** The saved screens that are here now. Ids can change, so a screen of the same size in the same place counts too. */
  function known(): ScreenInfo[] {
    const here = screens()
    const list = inUse
    const found = new Map<SavedScreen, ScreenInfo>()
    const take = (matches: (one: SavedScreen, screen: ScreenInfo) => boolean) => {
      for (const one of list) {
        if (found.has(one)) continue
        const match = here.find((screen) => ![...found.values()].includes(screen) && matches(one, screen))
        if (match) found.set(one, match)
      }
    }
    take((one, { id }) => one.id === id)
    take((one, { bounds }) => same(one, bounds))
    const next = list.map((one) => {
      const match = found.get(one)
      return match ? { id: match.id, ...match.bounds } : one
    })
    if (JSON.stringify(next) !== JSON.stringify(list)) save(next)
    return [...found.values()]
  }

  function arrange(): void {
    if (!running) return
    const wanted = known().filter(({ id }) => id !== mainScreen())
    const free = [...walls].filter(([, wall]) => !wanted.some(({ id }) => id === wall.screen)).map(([id]) => id)
    for (const { id: screen, bounds } of wanted) {
      const wallId = [...walls].find(([, wall]) => wall.screen === screen)?.[0] ?? free.shift()
      const wall = wallId && walls.get(wallId)
      if (!wall) open(screen, bounds)
      else {
        if (!same(wall.bounds, bounds)) wall.window.setBounds(bounds)
        Object.assign(wall, { screen, bounds })
      }
    }
    free.forEach(shut)
    share()
  }

  function open(screen: string, bounds: Bounds): void {
    const id = `wall-${++opened}`
    // Runs for a close that nothing here asked for, too.
    const window = openWindow(id, bounds, () => { if (walls.has(id)) forget(id) })
    walls.set(id, { screen, bounds, window })
  }

  function shut(id: string): void {
    const wall = walls.get(id)
    walls.delete(id)
    wall?.window.close()
  }

  function forget(id: string): void {
    const screen = walls.get(id)?.screen
    shut(id)
    save(walls.size ? inUse.filter((one) => one.id !== screen) : [])
    share()
  }

  return {
    start() { running = true; arrange() },
    stop() {
      running = false
      clearTimeout(timer)
      ;[...walls.keys()].forEach(shut)
      share()
    },
    state,
    setEnabled(on) {
      save(on ? screens().map(({ id, bounds }) => ({ id, ...bounds })) : [])
      arrange()
    },
    close: (id) => { if (walls.has(id)) forget(id) },
    screensChanged() {
      clearTimeout(timer)
      timer = setTimeout(arrange, SETTLE_DISPLAYS_MS)
    },
    sessionsChanged: share,
  }
}
