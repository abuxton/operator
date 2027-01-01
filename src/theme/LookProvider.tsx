import { useLayoutEffect, useMemo, type ReactNode } from 'react'
import type { Settings } from '../../core/settings'
import { applyPalette, buildLook, LookContext, useReducedMotion } from './look'

/** Gives everything inside it the colours and motion that the settings ask for. */
export function LookProvider({ settings, children }: { settings: Settings; children: ReactNode }) {
  const still = useReducedMotion()
  const { accent, background, agentColors, agentOrder, glow, rainGlyphs, rain, rainSpeed, rainDensity, rainFill, columnOrder, scanlines } = settings
  // Only what the colours depend on, because drawing the characters again takes a moment.
  const look = useMemo(
    () => buildLook({ accent, background, agentColors, agentOrder, glow, rainGlyphs }),
    [accent, background, agentColors, agentOrder, glow, rainGlyphs],
  )
  const access = useMemo(() => ({
    palette: look.palette, atlas: look.atlas, moving: rain && !still, rainSpeed: rainSpeed / 100, rainDensity: rainDensity / 100, rainFill: rainFill / 100,
    mixed: columnOrder === 'random',
  }), [look, rain, still, rainSpeed, rainDensity, rainFill, columnOrder])

  useLayoutEffect(() => applyPalette(look.palette, look.glow), [look])
  useLayoutEffect(() => { document.documentElement.dataset.scanlines = scanlines ? 'on' : 'off' }, [scanlines])

  return <LookContext.Provider value={access}>{children}</LookContext.Provider>
}
