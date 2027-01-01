import { createContext, useContext, useSyncExternalStore } from 'react'
import { derivePalette, type Palette } from '../../core/palette'
import { colorOfAgent, type Settings } from '../../core/settings'
import { createAtlas, type Atlas } from '../rain/draw'

export interface LookAccess {
  palette: Palette
  atlas: Atlas
  /** Whether anything may move: falling rain is on and the system doesn't ask for less motion. */
  moving: boolean
  /** 1 is normal. */
  rainSpeed: number
  rainDensity: number
  /** How much rain fills the space around the sessions. 0 is none. */
  rainFill: number
  /** Each session's columns have an order of their own. */
  mixed: boolean
}

export const LookContext = createContext<LookAccess | null>(null)

export function useLook(): LookAccess {
  const look = useContext(LookContext)
  if (!look) throw new Error('useLook needs a LookContext above it')
  return look
}

/** The characters are drawn once from these fonts, so they must be there first. They are bundled, so this is quick. */
export const loadRainFonts = (glyphs: string): Promise<unknown> =>
  Promise.all([document.fonts.load('21px DotGothic16', glyphs), document.fonts.load('700 19px "JetBrains Mono"')])
    .catch((error) => console.error('Could not load the rain fonts:', error))

type Colors = Pick<Settings, 'accent' | 'background' | 'agentColors' | 'agentOrder' | 'glow' | 'rainGlyphs'>

export function buildLook(settings: Colors): { palette: Palette; atlas: Atlas; glow: number } {
  const palette = derivePalette(settings)
  const { tokens, light } = palette
  // On a light background a glow is only a grey smudge.
  const glow = light ? 0 : settings.glow / 100
  const agents = new Set([...settings.agentOrder, ...Object.keys(settings.agentColors)])
  const atlas = createAtlas({
    background: tokens.bg, color: tokens.rain, head: tokens['rain-head'], glow,
    glyphs: settings.rainGlyphs,
    accents: [...agents].map((id) => colorOfAgent(settings, id)),
  })
  return { palette, atlas, glow }
}

/** Sets the `--op-*` colours that every stylesheet uses. */
export function applyPalette({ tokens, light }: Palette, glow: number, root = document.documentElement): void {
  for (const [token, color] of Object.entries(tokens)) root.style.setProperty(`--op-${token}`, color)
  root.style.setProperty('--op-glow', String(glow))
  root.style.colorScheme = light ? 'light' : 'dark'
}

const lessMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
export const useReducedMotion = () => useSyncExternalStore(
  (changed) => {
    lessMotion.addEventListener('change', changed)
    return () => lessMotion.removeEventListener('change', changed)
  },
  () => lessMotion.matches,
)
