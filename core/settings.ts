import { z } from 'zod'

export const DENSITIES = ['compact', 'default', 'comfortable'] as const
export const SCALE = { min: 0.8, max: 1.35, step: 0.05 } as const

const fields = {
  scale: z.number().min(SCALE.min).max(SCALE.max),
  density: z.enum(DENSITIES),
}

export type Settings = z.infer<z.ZodObject<typeof fields>>

export const DEFAULT_SETTINGS: Settings = { scale: 1, density: 'default' }

/** A change to some settings. Unlike a stored file, a bad value here is refused. */
export const settingsPatch = z.strictObject(fields).partial()
export type SettingsPatch = z.infer<typeof settingsPatch>

const stored = z.object({
  scale: fields.scale.catch(DEFAULT_SETTINGS.scale),
  density: fields.density.catch(DEFAULT_SETTINGS.density),
}).catch(DEFAULT_SETTINGS)

/** Reads stored settings. An invalid field falls back to its own default and the rest are kept. */
export const parseSettings = (raw: unknown): Settings => stored.parse(raw)
