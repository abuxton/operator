import { createContext } from 'react'
import type { SessionLink, SkillLink } from '../../core/api'
import type { RainView } from '../../core/rain-layout'
import type { ScreenId } from './screens'

/** A part of SETTINGS by its element id, or an agent's page in PLUGINS. */
export interface SectionLink { section: string }
export type ScreenLink = SessionLink | SkillLink

/** Opens another screen. For SESSIONS, `link` also opens a session, at a part of its detail, or shows those that used a skill. For SKILLS it opens the skill. */
export const NavigationContext = createContext<(screen: ScreenId, link?: ScreenLink | SectionLink) => void>(() => {})
/** The session or skill that the screen was asked for. A new object for each ask. */
export const LinkContext = createContext<ScreenLink | null>(null)
/** The section that SETTINGS was asked to show, by element id, or the agent whose page PLUGINS was asked for. A new object for each ask. */
export const SectionContext = createContext<{ id: string } | null>(null)
/** The help panel. `controls` is its place for what the screen can be told to do, while it is open. */
export const HelpContext = createContext<{ open: boolean; controls: HTMLElement | null; toggle(): void }>({ open: false, controls: null, toggle: () => {} })
/** The application's menu asked for the sessions to be read again. A new object for each ask. */
export const RefreshContext = createContext<object | null>(null)
/** Plays the start-up again, which ends on the home screen. */
export const ReplayContext = createContext<() => void>(() => {})
/** The level of the home screen's rain as last chosen, until Operator closes. Null is the one it opens in. */
export const RainLayoutContext = createContext<[RainView | null, (layout: RainView) => void]>([null, () => {}])
