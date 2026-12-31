import { z } from 'zod'
import { agentColor, PRESETS, type PresetName } from './palette'
import { RAIN_LAYOUTS } from './rain-startup'

export const DENSITIES = ['compact', 'default', 'comfortable'] as const
export const SCALE = { min: 0.8, max: 1.35, step: 0.05 } as const
/** Slider ranges, in percent. */
export const EFFECTS = {
  glow: { min: 0, max: 100 },
  rainSpeed: { min: 20, max: 220 },
  rainDensity: { min: 60, max: 160 },
} as const

/** The rain's characters: katakana, or marks from a telephone switchboard. */
export const RAIN_GLYPHS = ['katakana', 'switchboard'] as const
export type RainGlyphs = (typeof RAIN_GLYPHS)[number]

const color = z.string().regex(/^#[0-9a-f]{6}$/i)
const percent = ({ min, max }: { min: number; max: number }) => z.number().min(min).max(max)

/** Which screens have a wall or the main window, by display id. The rest is for finding one again when its id has changed. */
const savedScreen = z.object({ id: z.string(), x: z.number(), y: z.number(), width: z.number(), height: z.number() })
export type SavedScreen = z.infer<typeof savedScreen>

const fields = {
  scale: percent(SCALE),
  density: z.enum(DENSITIES),
  accent: color,
  background: color,
  /** Colours the person gave to agents, by agent id. The others follow the accent. */
  agentColors: z.record(z.string(), color),
  /** Agent ids in the order they were first seen, so a new one doesn't recolour the others. */
  agentOrder: z.array(z.string()),
  glow: percent(EFFECTS.glow),
  rainSpeed: percent(EFFECTS.rainSpeed),
  rainDensity: percent(EFFECTS.rainDensity),
  rainGlyphs: z.enum(RAIN_GLYPHS),
  scanlines: z.boolean(),
  rain: z.boolean(),
  /** Whether to show what sessions cost. */
  showCost: z.boolean(),
  /** The home screen's layout, as last used. */
  rainLayout: z.enum(RAIN_LAYOUTS),
  /** Stay in Downpour after the start-up, instead of settling into Monitors. */
  keepDownpour: z.boolean(),
  /** How recently a session was active to be on the home screen. */
  rainHours: z.number().min(1).max(24 * 7),
  /** The screens in use, once the person asked for all of them. */
  walls: z.array(savedScreen).max(32),
}

export type Settings = z.infer<z.ZodObject<typeof fields>>

export const DEFAULT_SETTINGS: Settings = {
  scale: 1,
  density: 'default',
  ...PRESETS.Phosphor,
  agentColors: {},
  agentOrder: [],
  glow: 60,
  rainSpeed: 100,
  rainDensity: 100,
  rainGlyphs: 'katakana',
  scanlines: true,
  rain: true,
  showCost: true,
  rainLayout: 'monitors',
  keepDownpour: false,
  rainHours: 24,
  walls: [],
}

/** A change to some settings. Unlike a stored file, a bad value here is refused. */
export const settingsPatch = z.strictObject(fields).partial()
export type SettingsPatch = z.infer<typeof settingsPatch>

const stored = z.object({
  scale: fields.scale.catch(DEFAULT_SETTINGS.scale),
  density: fields.density.catch(DEFAULT_SETTINGS.density),
  accent: fields.accent.catch(''),
  background: fields.background.catch(''),
  agentColors: fields.agentColors.catch({}),
  agentOrder: fields.agentOrder.catch([]),
  glow: fields.glow.catch(DEFAULT_SETTINGS.glow),
  rainSpeed: fields.rainSpeed.catch(DEFAULT_SETTINGS.rainSpeed),
  rainDensity: fields.rainDensity.catch(DEFAULT_SETTINGS.rainDensity),
  rainGlyphs: fields.rainGlyphs.catch(DEFAULT_SETTINGS.rainGlyphs),
  scanlines: fields.scanlines.catch(DEFAULT_SETTINGS.scanlines),
  rain: fields.rain.catch(DEFAULT_SETTINGS.rain),
  showCost: fields.showCost.catch(DEFAULT_SETTINGS.showCost),
  rainLayout: fields.rainLayout.catch(DEFAULT_SETTINGS.rainLayout),
  keepDownpour: fields.keepDownpour.catch(DEFAULT_SETTINGS.keepDownpour),
  rainHours: fields.rainHours.catch(DEFAULT_SETTINGS.rainHours),
  walls: fields.walls.catch(DEFAULT_SETTINGS.walls),
}).transform((settings): Settings =>
  // The two colours were chosen together, so one bad value replaces both.
  settings.accent && settings.background ? settings : { ...settings, ...PRESETS.Phosphor },
).catch(DEFAULT_SETTINGS)

/** Reads stored settings. An invalid field falls back to its own default and the rest are kept. */
export const parseSettings = (raw: unknown): Settings => stored.parse(raw)

/** The preset these colours are, or null for the person's own. */
export const presetOf = ({ accent, background }: Pick<Settings, 'accent' | 'background'>): PresetName | null =>
  (Object.keys(PRESETS) as PresetName[]).find((name) =>
    PRESETS[name].accent === accent.toLowerCase() && PRESETS[name].background === background.toLowerCase()) ?? null

/** A preset replaces the accent and background, and clears the colours given to agents. */
export const pickPreset = (name: PresetName): SettingsPatch => ({ ...PRESETS[name], agentColors: {} })

/** An agent's own colour if it was given one, otherwise its shade of the accent. */
export function colorOfAgent(settings: Pick<Settings, 'accent' | 'background' | 'agentColors' | 'agentOrder'>, id: string): string {
  const seen = settings.agentOrder.indexOf(id)
  return settings.agentColors[id]
    ?? agentColor(settings.accent, settings.background, seen < 0 ? settings.agentOrder.length : seen)
}
