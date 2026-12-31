import { z } from 'zod'
import { agentColor, PRESETS, type PresetName } from './palette'

export const DENSITIES = ['compact', 'default', 'comfortable'] as const
export const SCALE = { min: 0.8, max: 1.35, step: 0.05 } as const
/** Slider ranges, in percent. */
export const EFFECTS = {
  glow: { min: 0, max: 100 },
  rainSpeed: { min: 20, max: 220 },
  rainDensity: { min: 60, max: 160 },
} as const

const color = z.string().regex(/^#[0-9a-f]{6}$/i)
const percent = ({ min, max }: { min: number; max: number }) => z.number().min(min).max(max)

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
  scanlines: z.boolean(),
  rain: z.boolean(),
  /** Whether to show what sessions cost. */
  showCost: z.boolean(),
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
  scanlines: true,
  rain: true,
  showCost: true,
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
  scanlines: fields.scanlines.catch(DEFAULT_SETTINGS.scanlines),
  rain: fields.rain.catch(DEFAULT_SETTINGS.rain),
  showCost: fields.showCost.catch(DEFAULT_SETTINGS.showCost),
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
