import { createContext } from 'react'
import type { SessionLink } from '../../core/api'
import type { ScreenId } from './screens'

/** Opens another screen. For SESSIONS, `link` also opens a session, at a part of its detail. */
export const NavigationContext = createContext<(screen: ScreenId, link?: SessionLink) => void>(() => {})
/** The session that SESSIONS was asked to open. A new object for each ask. */
export const LinkContext = createContext<SessionLink | null>(null)
/** Plays the start-up again, which ends on the home screen. */
export const ReplayContext = createContext<() => void>(() => {})
/** Whether the home screen should open with its start-up, and what says that it's over. */
export const IntroContext = createContext<{ playing: boolean; end(): void }>({ playing: false, end() {} })
