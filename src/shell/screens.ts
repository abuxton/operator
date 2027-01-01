import { lazy, type LazyExoticComponent } from 'react'

export type ScreenId = 'rain' | 'sessions' | 'tokens' | 'activity' | 'plugins' | 'settings'

export interface Screen {
  id: ScreenId
  label: string
  /** Shown as the icon; the only thing visible when the sidebar is narrow. */
  glyph: string
  group: 'main' | 'bottom'
  component: LazyExoticComponent<() => React.JSX.Element>
}

/** In sidebar order, which is also the order of Cmd/Ctrl+1 to 6. */
export const SCREENS: Screen[] = [
  { id: 'rain', label: 'RAIN', glyph: 'ﾒ', group: 'main', component: lazy(() => import('../screens/Rain/Rain')) },
  { id: 'sessions', label: 'SESSIONS', glyph: 'ｾ', group: 'main', component: lazy(() => import('../screens/Sessions/SessionsScreen')) },
  { id: 'tokens', label: 'TOKENS', glyph: 'ﾄ', group: 'main', component: lazy(() => import('../screens/Tokens/Tokens')) },
  { id: 'activity', label: 'ACTIVITY', glyph: 'ｱ', group: 'main', component: lazy(() => import('../screens/Activity/Activity')) },
  { id: 'plugins', label: 'PLUGINS', glyph: 'ﾌ', group: 'bottom', component: lazy(() => import('../screens/Plugins/Plugins')) },
  { id: 'settings', label: 'SETTINGS', glyph: 'ﾗ', group: 'bottom', component: lazy(() => import('../screens/Settings/Settings')) },
]
