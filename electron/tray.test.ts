import type { MenuItemConstructorOptions } from 'electron'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Session } from '../core/merge'
import { ICON_SIZE, trayBitmap } from './tray-icon'
import { trayView } from './tray-template'

const made = vi.hoisted(() => ({ trays: [] as Record<string, ReturnType<typeof vi.fn>>[], menus: [] as { items: MenuItemConstructorOptions[]; fire(event: string): void }[] }))
vi.mock('electron', () => {
  class Tray {
    constructor() { made.trays.push(this as never) }
    setImage = vi.fn(); setTitle = vi.fn(); setToolTip = vi.fn(); setContextMenu = vi.fn(); destroy = vi.fn()
  }
  const image = { addRepresentation: () => undefined, setTemplateImage: () => undefined }
  const buildFromTemplate = (items: MenuItemConstructorOptions[]) => {
    const heard: Record<string, () => void> = {}
    const menu = { items, on: (event: string, listener: () => void) => { heard[event] = listener }, fire: (event: string) => heard[event]() }
    made.menus.push(menu)
    return menu
  }
  return { app: { focus: vi.fn() }, Menu: { buildFromTemplate }, nativeImage: { createFromBitmap: () => image }, Tray }
})
const { setUpTray } = await import('./tray')

const session = (key: string, rest: Partial<Session> = {}) =>
  ({ key, agent: 'acme', displayTitle: `Secret ${key}`, cwd: '/secret', lastPrompt: 'secret', status: 'running', turn: 'working', where: 'terminal', stale: false, ...rest }) as Session
const waits = (key: string, rest: Partial<Session> = {}) => session(key, { turn: 'waiting', ...rest })
const actions = { run: vi.fn(), show: vi.fn(), quit: vi.fn() }
const view = (sessions: Session[], names = false) => trayView({ sessions, agents: new Map([['acme', 'Acme & Co']]), names }, actions)
const labels = (menu: MenuItemConstructorOptions[]) => menu.flatMap(({ label }) => (label ? [label] : []))

it('counts only open sessions that are fresh', () => {
  const { waiting, tooltip, menu } = view([waits('a'), waits('b', { stale: true }), waits('c', { status: 'ended' }), session('d'), session('e', { turn: 'ready' })])
  expect(waiting).toBe(1)
  expect(tooltip).toBe('Operator: 1 session is waiting for you')
  expect(labels(menu)).toEqual(['Waiting for You: 1', 'Acme && Co, Terminal', 'Working: 1', 'Acme && Co, Terminal', '1 Other Open Session',
    'Open Operator', 'Operator Help', 'Menu Bar Settings…', 'Quit Operator'])
  expect(labels(view([]).menu)[0]).toBe('No Sessions Running')
})

it('tells nothing of what a session is about unless asked to', () => {
  const sessions = [waits('a'), session('b')]
  expect(JSON.stringify(view(sessions))).not.toMatch(/secret/i)
  expect(labels(view(sessions, true).menu)).toContain('Secret a (Acme && Co, Terminal)')
  expect(labels(view([waits('a', { displayTitle: 'x'.repeat(200) })], true).menu)[1].length).toBeLessThan(80)
})

it('opens the session that was chosen, and the list for more than it shows', () => {
  const { menu } = view(Array.from({ length: 8 }, (_, index) => waits(`s${index}`)))
  const choose = (at: number) => (menu[at].click as unknown as () => void)()
  choose(2)
  expect(actions.run).toHaveBeenLastCalledWith({ to: 'session', key: 's1' })
  expect(menu[7].label).toBe('2 More…')
  choose(7)
  expect(actions.run).toHaveBeenLastCalledWith({ to: 'screen', screen: 'sessions' })
})

it('draws two different shapes, as large as asked', () => {
  const shape = (waiting: boolean) => trayBitmap(waiting, 1).map((byte) => (byte ? 1 : 0))
  expect(trayBitmap(false, 2)).toHaveLength((ICON_SIZE * 2) ** 2 * 4)
  expect(shape(true)).not.toEqual(shape(false))
})

describe('the icon', () => {
  const { platform } = process
  beforeEach(() => {
    Object.defineProperty(process, 'platform', { value: 'darwin' })
    made.trays.length = made.menus.length = 0
  })
  afterEach(() => { Object.defineProperty(process, 'platform', { value: platform }) })

  function start(menuBarIcon = true) {
    const config = { menuBarIcon, menuBarNames: false }
    let list: Session[] = []
    let changed = () => {}
    const tray = setUpTray({
      config: () => config, agents: [{ id: 'acme', name: 'Acme' }], actions,
      sessions: { list: () => list, onChange: (listener) => { changed = listener } },
    })
    return { config, tray, become(next: Session[]) { list = next; changed() } }
  }

  it('follows the sessions, and shows a number from two on', () => {
    const { become } = start()
    const [tray] = made.trays
    become([waits('a')])
    expect(tray.setTitle.mock.lastCall![0]).toBe('')
    expect(tray.setToolTip).toHaveBeenLastCalledWith('Operator: 1 session is waiting for you')
    become([waits('a'), waits('b')])
    expect(tray.setTitle.mock.lastCall![0]).toBe(' 2')
    become([])
    expect(tray.setToolTip).toHaveBeenLastCalledWith('Operator: nothing is waiting for you')
  })

  it('leaves an open menu alone until it closes', async () => {
    const { become } = start()
    made.menus[0].fire('menu-will-show')
    become([waits('a')])
    expect(made.menus).toHaveLength(1)
    made.menus[0].fire('menu-will-close')
    await new Promise((resolve) => setImmediate(resolve))
    expect(made.menus).toHaveLength(2)
  })

  it('goes and comes with its setting', () => {
    const { config, tray } = start(false)
    expect(made.trays).toHaveLength(0)
    config.menuBarIcon = true
    tray.update()
    expect(made.trays).toHaveLength(1)
    config.menuBarIcon = false
    tray.update()
    expect(made.trays[0].destroy).toHaveBeenCalled()
  })
})
