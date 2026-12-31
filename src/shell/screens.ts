import { createElement, lazy, type LazyExoticComponent } from 'react'

export type ScreenId = 'rain' | 'sessions' | 'tokens' | 'activity' | 'plugins' | 'settings'

export interface Screen {
  id: ScreenId
  label: string
  /** Shown as the icon; the only thing visible when the sidebar is narrow. */
  glyph: string
  group: 'main' | 'bottom'
  component: LazyExoticComponent<() => React.JSX.Element>
}

const unbuilt = (label: string, coming: string) => lazy(async () => {
  const { Unbuilt } = await import('../screens/Unbuilt')
  return { default: () => createElement(Unbuilt, { label, coming }) }
})

/** In sidebar order, which is also the order of Cmd/Ctrl+1 to 6. */
export const SCREENS: Screen[] = [
  { id: 'rain', label: 'RAIN', glyph: 'ﾒ', group: 'main', component: unbuilt('RAIN', 'Your live sessions will fall here.') },
  { id: 'sessions', label: 'SESSIONS', glyph: 'ｾ', group: 'main', component: unbuilt('SESSIONS', 'Every session, from every agent, will be listed here.') },
  { id: 'tokens', label: 'TOKENS', glyph: 'ﾄ', group: 'main', component: unbuilt('TOKENS', 'Token use and cost will be charted here.') },
  { id: 'activity', label: 'ACTIVITY', glyph: 'ｱ', group: 'main', component: unbuilt('ACTIVITY', 'Your busiest days will show here.') },
  { id: 'plugins', label: 'PLUGINS', glyph: 'ﾌ', group: 'bottom', component: unbuilt('PLUGINS', 'You will switch agents and platforms on and off here.') },
  { id: 'settings', label: 'SETTINGS', glyph: 'ﾗ', group: 'bottom', component: lazy(() => import('../screens/Settings/Settings')) },
]
