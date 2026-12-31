import { z } from 'zod'
import type { SettingField, SettingValues } from '../core/contract'
import { openJsonStore } from './json-store'

const settingValues = z.record(z.string(), z.union([z.string(), z.boolean()]))
const stored = z.object({
  /** Agents and platforms that are switched off. */
  disabled: z.array(z.string()).catch([]),
  /** By platform id. */
  values: z.record(z.string(), settingValues).catch({}),
}).catch({ disabled: [], values: {} })

export type PluginSettings = z.infer<typeof stored>

export async function openPluginSettings(file: string) {
  const store = await openJsonStore(file, (raw) => stored.parse(raw))
  return {
    get: store.get,
    setEnabled: (id: string, on: boolean) => store.update((current) => ({
      ...current, disabled: [...current.disabled.filter((other) => other !== id), ...(on ? [] : [id])],
    })),
    setValues: (id: string, values: SettingValues) => store.update((current) => ({
      ...current, values: { ...current.values, [id]: { ...current.values[id], ...values } },
    })),
  }
}

const fits = ({ type }: SettingField, value: unknown) => typeof value === (type === 'toggle' ? 'boolean' : 'string')

/** Saved values that still fit their fields, with defaults for the rest. An empty text means "not set". */
export function valuesOf(fields: SettingField[], saved: SettingValues = {}): SettingValues {
  return Object.fromEntries(fields.flatMap((field) => {
    const own = saved[field.key]
    const value = fits(field, own) && own !== '' ? own : field.default
    return value === undefined ? [] : [[field.key, value]]
  }))
}

/** Refuses values the window may not send. A folder comes from the system's folder window, so here it can only be cleared. */
export function checkValues(fields: SettingField[], values: SettingValues): void {
  for (const [key, value] of Object.entries(values)) {
    const field = fields.find((candidate) => candidate.key === key)
    if (!field || !fits(field, value) || (field.type === 'folder' && value !== '')) throw new Error(`The setting ${key} can't be set to that`)
  }
}
