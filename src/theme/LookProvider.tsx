import { useLayoutEffect, useMemo, type ReactNode } from 'react'
import { shownIn, type Settings } from '../../core/settings'
import { applyPalette, buildLook, LookContext, useAccessible, useReducedMotion } from './look'

/** Gives everything inside it the colours and motion that the settings ask for. */
export function LookProvider({ settings, children }: { settings: Settings; children: ReactNode }) {
  const still = useReducedMotion()
  const accessible = useAccessible(settings)
  const { accent, background, agentColors, agentOrder, glow, rainGlyphs, rain, rainSpeed, rainDensity, rainFill, columnOrder, scanlines } = shownIn(settings, accessible)
  // Only what the colours depend on, because drawing the characters again takes a moment.
  const look = useMemo(
    () => buildLook({ accent, background, agentColors, agentOrder, glow, rainGlyphs }, accessible),
    [accessible, accent, background, agentColors, agentOrder, glow, rainGlyphs],
  )
  const access = useMemo(() => ({
    accessible, palette: look.palette, atlas: look.atlas, moving: rain && !still, rainSpeed: rainSpeed / 100, rainDensity: rainDensity / 100, rainFill: rainFill / 100,
    oneFall: accessible && settings.rain && !still ? { rainFill: settings.rainFill / 100 } : null,
    mixed: columnOrder === 'random',
  }), [accessible, look, rain, still, rainSpeed, rainDensity, rainFill, columnOrder, settings.rain, settings.rainFill])

  useLayoutEffect(() => applyPalette(look.palette, look.glow), [look])
  useLayoutEffect(() => { document.documentElement.dataset.scanlines = scanlines ? 'on' : 'off' }, [scanlines])

  useLayoutEffect(() => { document.documentElement.dataset.accessible = accessible ? 'on' : 'off' }, [accessible])

  return <LookContext.Provider value={access}>{children}</LookContext.Provider>
}
