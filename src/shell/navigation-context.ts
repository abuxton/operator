import { createContext } from 'react'
import type { SessionLink } from '../../core/api'
import type { RainLayout } from '../../core/rain-layout'
import type { ScreenId } from './screens'

/** Opens another screen. For SESSIONS, `link` also opens a session, at a part of its detail. */
export const NavigationContext = createContext<(screen: ScreenId, link?: SessionLink) => void>(() => {})
/** The session that SESSIONS was asked to open. A new object for each ask. */
export const LinkContext = createContext<SessionLink | null>(null)
/** The section that SETTINGS was asked to show, by element id, or the agent whose page PLUGINS was asked for. A new object for each ask. */
export const SectionContext = createContext<{ id: string } | null>(null)
/** The help panel. `controls` is its place for what the screen can be told to do, while it is open. */
export const HelpContext = createContext<{ open: boolean; controls: HTMLElement | null; toggle(): void }>({ open: false, controls: null, toggle: () => {} })
/** The application's menu asked for the sessions to be read again. A new object for each ask. */
export const RefreshContext = createContext<object | null>(null)
/** Plays the start-up again, which ends on the home screen. */
export const ReplayContext = createContext<() => void>(() => {})
/** The home screen's layout as last chosen, until Operator closes. Null is the one it opens in. */
export const RainLayoutContext = createContext<[RainLayout | null, (layout: RainLayout) => void]>([null, () => {}])
