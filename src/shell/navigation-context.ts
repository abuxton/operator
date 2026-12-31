import { createContext } from 'react'
import type { ScreenId } from './screens'

/** Opens another screen. */
export const NavigationContext = createContext<(screen: ScreenId) => void>(() => {})
/** Plays the start-up again, which ends on the home screen. */
export const ReplayContext = createContext<() => void>(() => {})
