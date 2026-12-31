import { copyFile, readFile } from 'node:fs/promises'
import { parseSettings, type Settings, type SettingsPatch } from '../core/settings'
import { atomicWriteJson } from './atomic-json'

export interface SettingsStore {
  get(): Settings
  set(patch: SettingsPatch): Promise<Settings>
}

async function load(file: string): Promise<Settings> {
  let text: string
  try {
    text = await readFile(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error('Could not read settings:', error)
    return parseSettings(undefined)
  }
  try {
    return parseSettings(JSON.parse(text))
  } catch {
    // Probably a slip in a hand edit. The next save would overwrite it, so keep a copy.
    const copy = file.replace(/\.json$/, '.invalid.json')
    console.error(`Settings are not valid JSON, so defaults are in use. Your file is kept as ${copy}`)
    await copyFile(file, copy).catch((error) => console.error('Could not keep a copy:', error))
    return parseSettings(undefined)
  }
}

export async function openSettings(file: string): Promise<SettingsStore> {
  let current = await load(file)
  let queue: Promise<unknown> = Promise.resolve()
  return {
    get: () => current,
    set(patch) {
      // One at a time, so overlapping changes build on each other.
      const saved = queue.then(async () => {
        const next = { ...current, ...patch }
        await atomicWriteJson(file, next)
        current = next
        return next
      })
      queue = saved.catch(() => undefined)
      return saved
    },
  }
}
