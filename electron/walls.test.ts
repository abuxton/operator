import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { SavedScreen } from '../core/settings'
import { createWallManager, SETTLE_DISPLAYS_MS, type Bounds, type ScreenInfo } from './walls'

const screen = (id: string, x = 0, width = 1000): ScreenInfo => ({ id, bounds: { x, y: 0, width, height: 1000 } })
const LAPTOP = screen('laptop')
const LEFT = screen('left', 1000)
const RIGHT = screen('right', 2000)

function setUp({ screens = [LAPTOP, LEFT], saved = [] as SavedScreen[], sessions = 6 } = {}) {
  const windows = new Map<string, { bounds: Bounds; closed(): void }>()
  const world = { screens, saved, main: 'laptop' as string | null, sessions, opened: 0 }
  const onChange = vi.fn()
  const manager = createWallManager({
    screens: () => world.screens,
    mainScreen: () => world.main,
    mainArea: () => ({ width: 1000, height: 1000 }),
    sessions: () => Array.from({ length: world.sessions }, (_, i) => ({ key: `s${i}`, status: 'idle' as const })),
    saved: () => world.saved,
    save: (next) => { world.saved = next },
    openWindow(id, bounds, closed) {
      world.opened++
      windows.set(id, { bounds, closed })
      return {
        setBounds: (next) => { windows.get(id)!.bounds = next },
        close: () => { windows.delete(id); closed() },
      }
    },
    onChange,
  })
  const at = () => [...windows.values()].map(({ bounds }) => bounds.x).sort()
  const later = () => { manager.screensChanged(); vi.advanceTimersByTime(SETTLE_DISPLAYS_MS) }
  const on = (id: string) => Object.values(manager.state().shares).filter((each) => each === id).length
  return { manager, world, windows, at, later, on, onChange }
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

it('opens a wall on every other screen when asked, and shares the sessions', () => {
  const { manager, at, on } = setUp({ screens: [LAPTOP, LEFT, RIGHT] })
  manager.start()
  expect(at()).toEqual([])
  expect(manager.state()).toMatchObject({ screens: 3, spare: true, open: [] })
  expect(on('main')).toBe(6)
  manager.setEnabled(true)
  expect(at()).toEqual([1000, 2000])
  expect(manager.state().spare).toBe(false)
  expect([on('main'), ...manager.state().open.map(on)]).toEqual([2, 2, 2])
  manager.setEnabled(false)
  expect(at()).toEqual([])
  expect(on('main')).toBe(6)
})

it('closes one wall for good, and leaves the others', () => {
  const { manager, at, world, later, on } = setUp({ screens: [LAPTOP, LEFT, RIGHT] })
  manager.start()
  manager.setEnabled(true)
  manager.close(manager.state().open[0])
  expect(at()).toEqual([2000])
  expect(on('main') + on(manager.state().open[0])).toBe(6)
  later()
  expect(at()).toEqual([2000])
  expect(world.saved.map(({ id }) => id)).not.toContain('left')
  // Closing the last one forgets the rest, so nothing opens when the main window moves.
  manager.close(manager.state().open[0])
  expect(world.saved).toEqual([])
})

it('waits for docking to finish', () => {
  const { manager, world, later } = setUp()
  manager.start()
  manager.setEnabled(true)
  world.screens = [LAPTOP]
  manager.screensChanged()
  vi.advanceTimersByTime(SETTLE_DISPLAYS_MS - 100)
  world.screens = [LAPTOP, LEFT]
  later()
  expect(world.opened).toBe(1)
})

it('closes the wall of a screen that goes, and opens it when the screen is back, even with another id', () => {
  const { manager, world, at, later, on } = setUp()
  manager.start()
  manager.setEnabled(true)
  world.screens = [LAPTOP]
  later()
  expect(at()).toEqual([])
  expect(on('main')).toBe(6)
  world.screens = [LAPTOP, { ...LEFT, id: 'left-again' }]
  later()
  expect(at()).toEqual([1000])
  expect(world.saved.map(({ id }) => id)).toEqual(['laptop', 'left-again'])
})

it('remembers its screens at launch, and leaves new ones alone', () => {
  const saved = [LAPTOP, LEFT].map(({ id, bounds }) => ({ id, ...bounds }))
  const { manager, world, at, later } = setUp({ screens: [LAPTOP, RIGHT], saved })
  manager.start()
  expect(at()).toEqual([])
  expect(manager.state().spare).toBe(true)
  world.screens = [LAPTOP, LEFT, RIGHT]
  later()
  expect(at()).toEqual([1000])
})

it('swaps places with the main window, keeping its sessions', () => {
  const { manager, world, at, later } = setUp()
  manager.start()
  manager.setEnabled(true)
  const before = manager.state()
  world.main = 'left'
  later()
  expect(at()).toEqual([0])
  expect(world.opened).toBe(1)
  expect(manager.state()).toEqual(before)
})

it('follows a screen that changes size', () => {
  const { manager, world, windows, later } = setUp()
  manager.start()
  manager.setEnabled(true)
  world.screens = [LAPTOP, screen('left', 1000, 1500)]
  later()
  expect([...windows.values()][0].bounds.width).toBe(1500)
})

it('closes with the main window without forgetting, and opens with it again', () => {
  const { manager, world, at } = setUp()
  manager.start()
  manager.setEnabled(true)
  world.main = null
  manager.stop()
  expect(at()).toEqual([])
  expect(world.saved).toHaveLength(2)
  world.main = 'laptop'
  manager.start()
  expect(at()).toEqual([1000])
})

it("counts a wall closed by the system's own shortcut as closed by the person", () => {
  const { manager, windows, world } = setUp()
  manager.start()
  manager.setEnabled(true)
  const [wall] = windows.values()
  wall.closed()
  expect(manager.state().open).toEqual([])
  expect(world.saved).toEqual([])
})

it('tells the windows only when something changed', () => {
  const { manager, world, onChange } = setUp()
  manager.start()
  onChange.mockClear()
  manager.sessionsChanged()
  expect(onChange).not.toHaveBeenCalled()
  world.sessions = 7
  manager.sessionsChanged()
  expect(onChange).toHaveBeenCalledTimes(1)
})
