import { constants, watch, type FSWatcher } from 'node:fs'
import { access, copyFile, mkdir, readFile, readlink, realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import {
  CONFIG, configDefaults, configSchema, problemText, readConfig, type Config, type ConfigPatch, type PluginConfig, type ReadConfig,
} from '../core/config'
import type { PluginManifest, SettingValues } from '../core/contract'
import { atomicWrite, atomicWriteJson } from './atomic-json'
import { jsonErrorLine } from './json-line'

/** Editors write a file in several steps. */
export const SETTLE_WRITES_MS = 150

export const CONFIG_FILE = 'config.json'
export const DEFAULTS_FILE = 'config.defaults.json'
const SCHEMA_FILE = 'config.schema.json'
const BACKUP_FILE = 'config.backup.json'

type Raw = Record<string, unknown>
const NEW_FILE: Raw = { $schema: `./${SCHEMA_FILE}` }

export interface ConfigStatus {
  /** Why nothing can be saved. */
  locked?: string
  /** What is wrong with single settings, in words. */
  problems: string[]
}

export interface ConfigStore {
  get(): Config
  plugins(): PluginConfig
  status(): ConfigStatus
  /** Changes only the named settings. One that goes back to its default leaves the file. */
  set(patch: ConfigPatch): Promise<void>
  setEnabled(pluginId: string, on: boolean): Promise<void>
  setValues(platformId: string, values: SettingValues): Promise<void>
  /** Back to every default. Keeps the old file as config.backup.json. */
  reset(): Promise<void>
  /** Writes the file again if it was deleted, so there is something to open. */
  ensure(): Promise<void>
  /** Called once for each change, whether it was made here or in the file. */
  onChange(listener: (before: ReadConfig, after: ReadConfig) => void): void
  onStatus(listener: () => void): void
  close(): void
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code
const isObject = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value)
const inside = (raw: Raw, name: string): Raw => (isObject(raw[name]) ? raw[name] : {})

/** Sets each entry, or removes it when it is undefined. The others keep their place. */
function withEntries(raw: Raw, entries: Raw): Raw {
  const next = { ...raw }
  for (const [name, value] of Object.entries(entries)) {
    if (value === undefined) delete next[name]
    else next[name] = value
  }
  return next
}
const orNothing = (value: Raw | unknown[]) => (Object.keys(value).length ? value : undefined)

/** The file that a link leads to, or the file itself. */
const targetOf = (file: string) => realpath(file)
  .catch(() => readlink(file).then((link) => path.resolve(path.dirname(file), link)))
  .catch(() => file)

/** Saving replaces the file, which would work on a read-only one too, so look first. */
async function isWritable(target: string): Promise<boolean> {
  try {
    const info = await stat(target).catch(() => null)
    if (info && !(info.mode & 0o222)) return false
    if (info) await access(target, constants.W_OK)
    const folder = path.dirname(target)
    await access(folder, constants.W_OK)
    return (await stat(folder)).isDirectory()
  } catch {
    return false
  }
}

/** Opens the person's config.json, and writes the files that explain it. `unmoved` is used while there is no file. */
export async function openConfig(dir: string, { manifests = [], unmoved }: { manifests?: PluginManifest[]; unmoved?: Raw } = {}): Promise<ConfigStore> {
  const file = path.join(dir, CONFIG_FILE)
  const changeListeners: ((before: ReadConfig, after: ReadConfig) => void)[] = []
  const statusListeners: (() => void)[] = []

  let raw: Raw = unmoved ?? {}
  let current = readConfig(raw, manifests)
  /** What the file held when it was last read or written. Null when there was none. */
  let known: string | null | undefined
  let broken: string | undefined
  let writable = true
  let loaded = false

  const status = (): ConfigStatus => ({
    locked: broken ?? (writable ? undefined : `${CONFIG_FILE} can't be changed, so settings are read-only.`),
    // What was wrong in the last version that could be read may be long gone from this one.
    problems: broken ? [] : current.problems.map(problemText),
  })

  /** The one way that settings change, whoever changed them. */
  function use(next: Raw): void {
    const before = current
    raw = next
    current = readConfig(raw, manifests)
    if (!same([before.config, before.plugins], [current.config, current.plugins])) {
      for (const listener of changeListeners) listener(before, current)
    }
  }

  function take(text: string | null): void {
    if (text === known) return
    known = text
    if (text === null) {
      broken = undefined
      use(loaded ? {} : unmoved ?? {})
      return
    }
    const instead = `so ${loaded ? 'your last good settings' : 'the defaults'} are in use. Fix it to save changes here.`
    const plain = text.replace(/^\uFEFF/, '')
    try {
      const parsed: unknown = JSON.parse(plain)
      if (!isObject(parsed)) {
        broken = `${CONFIG_FILE} has to be one list of settings in { }, ${instead}`
        return
      }
      broken = undefined
      loaded = true
      use(parsed)
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error
      broken = `${CONFIG_FILE} has a mistake on line ${jsonErrorLine(plain)}, ${instead}`
    }
  }

  async function telling(work: () => Promise<void>): Promise<void> {
    const before = status()
    try {
      await work()
    } finally {
      if (!same(before, status())) for (const listener of statusListeners) listener()
    }
  }

  async function read(): Promise<void> {
    const target = await targetOf(file)
    try {
      take(await readFile(target, 'utf8'))
    } catch (error) {
      if (codeOf(error) === 'ENOENT' || codeOf(error) === 'ENOTDIR') take(null)
      else {
        known = undefined
        broken = `${CONFIG_FILE} can't be read, so ${loaded ? 'your last good settings' : 'the defaults'} are in use.`
        console.error(`Could not read ${file}:`, error)
      }
    }
    writable = await isWritable(target)
    follow(target)
  }

  async function write(next: Raw): Promise<void> {
    // Keep the indentation of someone who prefers another.
    const indent = /^\s*\{\r?\n([ \t]+)"/.exec(known ?? '')?.[1] ?? '  '
    const text = `${JSON.stringify(next, null, indent)}\n`
    const target = await targetOf(file)
    try {
      const mode = await stat(target).then((info) => info.mode, () => undefined)
      await atomicWrite(target, text, mode)
    } catch (error) {
      console.error(`Could not save ${file}:`, error)
      throw new Error(`${CONFIG_FILE} couldn't be saved (${codeOf(error) ?? 'unknown error'}). Check that your disk isn't full, then try again.`, { cause: error })
    }
    take(text)
  }

  let queue: Promise<unknown> = Promise.resolve()
  /** One at a time, so overlapping changes build on each other. */
  function inTurn(work: () => Promise<void>): Promise<void> {
    const done = queue.then(() => telling(work))
    queue = done.catch(() => undefined)
    return done
  }

  /** Reads the file again first, so an edit made by hand a moment ago is kept. */
  const change = (edit: (raw: Raw) => Raw) => inTurn(async () => {
    await read()
    const { locked } = status()
    if (locked) throw new Error(locked)
    const next = edit(raw)
    if (known === null || !same(next, raw)) await write(next)
  })

  const changePlugins = (edit: (plugins: Raw) => Raw) => change((now) =>
    withEntries(now, { plugins: orNothing(edit(inside(now, 'plugins'))) }))

  const watchers = new Map<string, FSWatcher>()
  let timer: ReturnType<typeof setTimeout> | undefined
  let closed = false

  function readSoon(): void {
    clearTimeout(timer)
    timer = setTimeout(() => { inTurn(read).catch((error) => console.error(`Could not follow ${file}:`, error)) }, SETTLE_WRITES_MS)
  }

  /** Watches folders, because editors save by replacing the file. A link's own folder and its target's both count. */
  function follow(target: string): void {
    if (closed) return
    const wanted = new Map([[dir, CONFIG_FILE], [path.dirname(target), path.basename(target)]])
    for (const [folder, watcher] of watchers) {
      if (wanted.has(folder)) continue
      watcher.close()
      watchers.delete(folder)
    }
    for (const [folder, name] of wanted) {
      if (watchers.has(folder)) continue
      try {
        const watcher = watch(folder, (_event, changed) => {
          if (changed && changed !== name && changed !== CONFIG_FILE) return
          readSoon()
        })
        watcher.on('error', (error) => {
          console.error(`Stopped watching ${folder}:`, error)
          watcher.close()
          watchers.delete(folder)
        })
        watchers.set(folder, watcher)
        // macOS can miss what happens in the first moment of watching.
        readSoon()
      } catch (error) {
        console.error(`Could not watch ${folder}, so edits there show after a restart:`, error)
      }
    }
  }

  const explain = async (name: string, contents: unknown) => {
    const text = `${JSON.stringify(contents, null, 2)}\n`
    if (await readFile(path.join(dir, name), 'utf8').catch(() => '') !== text) await atomicWriteJson(path.join(dir, name), contents)
  }

  await mkdir(dir, { recursive: true }).catch((error) => console.error(`Could not make ${dir}:`, error))
  await read()
  for (const [name, contents] of [[DEFAULTS_FILE, configDefaults(manifests)], [SCHEMA_FILE, configSchema(manifests)]] as const) {
    await explain(name, contents).catch((error) => console.error(`Could not write ${name}:`, error))
  }
  // With settings that couldn't be moved here, no file means the next start tries again.
  if (known === null && writable && !unmoved) await write(NEW_FILE).catch(() => undefined)

  return {
    get: () => current.config,
    plugins: () => current.plugins,
    status,
    set: (patch) => change((now) => withEntries(now, Object.fromEntries((Object.keys(patch) as (keyof Config)[])
      .map((name) => [name, same(patch[name], CONFIG[name].default) ? undefined : patch[name]])))),
    setEnabled: (pluginId, on) => changePlugins((plugins) => {
      const off = (Array.isArray(plugins.off) ? plugins.off : []).filter((id) => id !== pluginId)
      return withEntries(plugins, { off: orNothing(on ? off : [...off, pluginId]) })
    }),
    setValues: (platformId, values) => changePlugins((plugins) => {
      const settings = inside(plugins, 'settings')
      // An empty text means "not set".
      const own = withEntries(inside(settings, platformId), Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value === '' ? undefined : value])))
      return withEntries(plugins, { settings: orNothing(withEntries(settings, { [platformId]: orNothing(own) })) })
    }),
    reset: () => inTurn(async () => {
      await read()
      if (!writable) throw new Error(status().locked)
      if (known === null || (!broken && same(raw, NEW_FILE))) return
      await copyFile(await targetOf(file), path.join(dir, BACKUP_FILE)).catch((error) => {
        throw new Error(`Nothing was reset, because ${BACKUP_FILE} couldn't be written (${codeOf(error)}).`, { cause: error })
      })
      await write(NEW_FILE)
    }),
    ensure: () => inTurn(async () => {
      await read()
      if (known === null) await write({ ...NEW_FILE, ...raw })
    }),
    onChange(listener) { changeListeners.push(listener) },
    onStatus(listener) { statusListeners.push(listener) },
    close() {
      closed = true
      clearTimeout(timer)
      for (const watcher of watchers.values()) watcher.close()
      watchers.clear()
    },
  }
}
