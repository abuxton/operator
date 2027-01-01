import type { MenuItemConstructorOptions } from 'electron'
import { PLACES, stateOf } from '../core/marks'
import type { MenuCommand } from '../core/menu'
import type { Session } from '../core/merge'
import { asLabel } from './menu-template'

/** How many sessions of one kind the menu lists before it only counts them. */
const MOST = 6
const LONGEST = 48
const SEPARATOR: MenuItemConstructorOptions = { type: 'separator' }

type Shown = Pick<Session, 'key' | 'agent' | 'displayTitle' | 'status' | 'turn' | 'threads' | 'where' | 'stale'>

export interface TrayView {
  /** How many sessions can't go on without the person. */
  waiting: number
  tooltip: string
  menu: MenuItemConstructorOptions[]
}

export interface TrayActions {
  run(command: MenuCommand): void
  show(): void
  quit(): void
}

const cut = (text: string) => (text.length > LONGEST ? `${text.slice(0, LONGEST - 1).trimEnd()}…` : text)

/**
 * What the icon in the menu bar says and lists. Others may see the screen, so without `names` it tells only the
 * agent and where it runs.
 */
export function trayView({ sessions, agents, names }: {
  sessions: Shown[]
  /** Agent id to its name. */
  agents: Map<string, string>
  names: boolean
}, act: TrayActions): TrayView {
  const open = sessions.filter(({ status, stale }) => status === 'running' && !stale)
  const waiting = open.filter((session) => stateOf(session) === 'waiting')
  const working = open.filter((session) => stateOf(session) === 'working')
  const others = open.length - waiting.length - working.length

  const item = ({ key, agent, where, displayTitle }: Shown): MenuItemConstructorOptions => {
    const kind = [agents.get(agent) ?? agent, where && PLACES[where]].filter(Boolean).join(', ')
    return { label: asLabel(names ? `${cut(displayTitle.split('\n')[0])} (${kind})` : kind), click: () => act.run({ to: 'session', key }) }
  }
  const toSessions = (label: string): MenuItemConstructorOptions => ({ label, click: () => act.run({ to: 'screen', screen: 'sessions' }) })
  const group = (title: string, list: Shown[]): MenuItemConstructorOptions[] => (list.length ? [
    { type: 'header', label: `${title}: ${list.length}` },
    ...list.slice(0, MOST).map(item),
    ...(list.length > MOST ? [toSessions(`${list.length - MOST} More…`)] : []),
    SEPARATOR,
  ] : [])

  const needs = waiting.length === 1 ? '1 session is waiting for you' : `${waiting.length} sessions are waiting for you`
  return {
    waiting: waiting.length,
    tooltip: `Operator: ${waiting.length ? needs : 'nothing is waiting for you'}`,
    menu: [
      ...(open.length ? [] : [{ label: 'No Sessions Running', enabled: false }, SEPARATOR]),
      ...group('Waiting for You', waiting),
      ...group('Working', working),
      ...(others ? [toSessions(others === 1 ? '1 Other Open Session' : `${others} Other Open Sessions`), SEPARATOR] : []),
      { label: 'Open Operator', click: act.show },
      { label: 'Operator Help', click: () => act.run({ to: 'help' }) },
      { label: 'Menu Bar Settings…', click: () => act.run({ to: 'screen', screen: 'settings', section: 'menu-bar' }) },
      SEPARATOR,
      { label: 'Quit Operator', click: act.quit },
    ],
  }
}
