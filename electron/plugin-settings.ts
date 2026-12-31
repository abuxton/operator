import { fitsField } from '../core/config'
import type { SettingField, SettingValues } from '../core/contract'

/** Saved values that still fit their fields, with defaults for the rest. An empty text means "not set", and `~` in a folder is `home`. */
export function valuesOf(fields: SettingField[], saved: SettingValues = {}, home = '~'): SettingValues {
  return Object.fromEntries(fields.flatMap((field) => {
    const own = saved[field.key]
    const value = fitsField(field, own) && own !== '' ? own : field.default
    return value === undefined ? [] : [[field.key, field.type === 'folder' && typeof value === 'string' ? value.replace(/^~(?=$|[/\\])/, () => home) : value]]
  }))
}

/** Refuses values the window may not send. A folder comes from the system's folder window, so here it can only be cleared. */
export function checkValues(fields: SettingField[], values: SettingValues): void {
  for (const [key, value] of Object.entries(values)) {
    const field = fields.find((candidate) => candidate.key === key)
    if (!field || !fitsField(field, value) || (field.type === 'folder' && value !== '')) throw new Error(`The setting ${key} can't be set to that`)
  }
}
