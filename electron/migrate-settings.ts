import { access, readFile, rename } from 'node:fs/promises'
import path from 'node:path'
import { CONFIG, readConfig, type Config } from '../core/config'
import { parseState } from '../core/settings'
import { atomicWriteJson } from './atomic-json'

type Raw = Record<string, unknown>

const exists = (file: string) => access(file).then(() => true, () => false)

/** Undefined when there is no such file. One that isn't valid JSON has nothing to move. */
async function readOld(file: string): Promise<Raw | undefined> {
  let text: string
  try {
    text = await readFile(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
  try {
    const raw: unknown = JSON.parse(text)
    return typeof raw === 'object' && raw !== null ? raw as Raw : {}
  } catch {
    return {}
  }
}

/** What the old files hold that differs from the defaults, as config.json has it. */
function toConfig(settings: Raw = {}, plugins: Raw = {}): Raw {
  const { config, plugins: { off, settings: values } } = readConfig({ ...settings, plugins: { off: plugins.disabled ?? [], settings: plugins.values ?? {} } })
  const changed = (Object.keys(CONFIG) as (keyof Config)[])
    .filter((name) => JSON.stringify(config[name]) !== JSON.stringify(CONFIG[name].default))
  const kept = {
    ...(off.length ? { off } : {}),
    ...(Object.keys(values).length ? { settings: values } : {}),
  }
  return {
    $schema: './config.schema.json',
    ...Object.fromEntries(changed.map((name) => [name, config[name]])),
    ...(Object.keys(kept).length ? { plugins: kept } : {}),
  }
}

/**
 * Moves settings.json and plugins.json, from before there was a config.json, to config.json and state.json. The old
 * files are renamed only once everything is in its new place. If something fails, they stay for the next start, and
 * what couldn't be moved is returned.
 */
export async function migrateSettings({ userData, config, state }: { userData: string; config: string; state: string }): Promise<Raw | undefined> {
  const oldSettings = path.join(userData, 'settings.json')
  const oldPlugins = path.join(userData, 'plugins.json')
  let moving: Raw | undefined
  try {
    const [settings, plugins] = await Promise.all([readOld(oldSettings), readOld(oldPlugins)])
    if (!settings && !plugins) return undefined
    if (!await exists(config)) moving = toConfig(settings, plugins)
    if (settings && !await exists(state)) await atomicWriteJson(state, parseState(settings))
    if (moving) await atomicWriteJson(config, moving)
    moving = undefined
    if (settings) await rename(oldSettings, path.join(userData, 'settings.old.json'))
    if (plugins) await rename(oldPlugins, path.join(userData, 'plugins.old.json'))
  } catch (error) {
    console.error('Could not move the settings to config.json. Operator will try again at the next start:', error)
  }
  return moving
}
