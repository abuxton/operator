import { z } from 'zod'
import { DEFAULT_CONFIG, FONT_SIZE, type Config, type ConfigPatch } from './config'
import { agentColor, PRESETS, readableAgentColor, type PresetName } from './palette'

export { ACCESSIBLE, COLUMN_ORDERS, DENSITIES, EFFECTS, FONT_SIZE, RAIN_GLYPHS, SCALE, VOLUME, type RainGlyphs } from './config'

/** Which screens have a wall or the main window, by display id. The rest is for finding one again when its id has changed. */
const savedScreen = z.object({ id: z.string(), x: z.number(), y: z.number(), width: z.number(), height: z.number() })
export type SavedScreen = z.infer<typeof savedScreen>

/** What the app remembers by itself. What a person sets is in `Config`. */
export interface State {
  /** Agent ids in the order they were first seen, so a new one doesn't recolour the others. */
  agentOrder: string[]
  /** The screens in use, once the person asked for all of them. */
  walls: SavedScreen[]
}

const state: z.ZodType<State> = z.object({
  agentOrder: z.array(z.string()).catch([]),
  walls: z.array(savedScreen).max(32).catch([]),
}).catch({ agentOrder: [], walls: [] })

/** Reads the stored state. An invalid field starts again and the other is kept. */
export const parseState = (raw: unknown): State => state.parse(raw)

export type Settings = Config & State
export type SettingsPatch = ConfigPatch

export const DEFAULT_SETTINGS: Settings = { ...DEFAULT_CONFIG, agentOrder: [], walls: [] }

/** What text sizes are multiplied by, for `--op-text-scale`. */
export const textScale = ({ fontSize }: Pick<Settings, 'fontSize'>): number => fontSize / FONT_SIZE.default

/** The preset these colours are, or null for the person's own. */
export const presetOf = ({ accent, background }: Pick<Settings, 'accent' | 'background'>): PresetName | null =>
  (Object.keys(PRESETS) as PresetName[]).find((name) =>
    PRESETS[name].accent === accent.toLowerCase() && PRESETS[name].background === background.toLowerCase()) ?? null

/** A preset replaces the accent and background, and clears the colours given to agents. */
export const pickPreset = (name: PresetName): SettingsPatch => ({ ...PRESETS[name], agentColors: {} })

/** An agent's own colour if it was given one, otherwise its shade of the accent. `asText` gives the nearest shade that words can have, which accessible mode uses for shapes too. */
export function colorOfAgent(settings: Pick<Settings, 'accent' | 'background' | 'agentColors' | 'agentOrder'>, id: string, asText = false): string {
  const seen = settings.agentOrder.indexOf(id)
  const color = settings.agentColors[id]
    ?? agentColor(settings.accent, settings.background, seen < 0 ? settings.agentOrder.length : seen)
  return asText ? readableAgentColor(color, settings) : color
}

/** What accessible mode shows in place of some settings. They are not changed, so they are back when it is off. */
export const shownIn = <S extends Pick<Settings, 'rain' | 'glow' | 'scanlines' | 'rainFill' | 'columnOrder' | 'sound'>>(settings: S, accessible: boolean): S =>
  (accessible ? { ...settings, rain: false, glow: 0, scanlines: false, rainFill: 0, columnOrder: 'agent-first', sound: false } : settings)
