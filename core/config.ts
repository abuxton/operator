import { z } from 'zod'
import { autoTagRule, type AutoTagRule } from './auto-tags'
import type { PluginManifest, SettingField, SettingValues } from './contract'
import { PRESETS } from './palette'

export const DENSITIES = ['compact', 'default', 'comfortable'] as const
/** Its top is twice the normal size, which WCAG 1.4.4 asks for. */
export const SCALE = { min: 0.8, max: 2, step: 0.05 } as const
/** The size of ordinary text, in pixels before the UI scale. */
export const FONT_SIZE = { min: 12, max: 20, default: 15 } as const
/** Slider ranges, in percent. */
export const EFFECTS = {
  glow: { min: 0, max: 100 },
  rainSpeed: { min: 20, max: 220 },
  rainDensity: { min: 60, max: 160 },
  rainFill: { min: 0, max: 150 },
} as const

/** How loud the sounds are, in percent. */
export const VOLUME = { min: 0, max: 100 } as const

/** The rain's characters: katakana, or marks from a telephone switchboard. */
export const RAIN_GLYPHS = ['katakana', 'switchboard'] as const
export type RainGlyphs = (typeof RAIN_GLYPHS)[number]
export const COLUMN_ORDERS = ['random', 'agent-first'] as const
export type ColumnOrder = (typeof COLUMN_ORDERS)[number]

/** Whether accessible mode is on: as the computer asks for more contrast, or always, or never. */
export const ACCESSIBLE = ['system', 'on', 'off'] as const
export type Accessible = (typeof ACCESSIBLE)[number]

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/)
const programPath = z.string().max(1000).regex(/^$|^\/|^[A-Za-z]:[\\/]/).describe('the whole path of a program, or ""')
const between = ({ min, max }: { min: number; max: number }) => z.number().min(min).max(max)

/** Everything a person can set, apart from plugins. */
export interface Config {
  accessible: Accessible
  accent: string
  background: string
  agentColors: Record<string, string>
  glow: number
  rainGlyphs: RainGlyphs
  agentIcons: boolean
  columnOrder: ColumnOrder
  rainSpeed: number
  rainDensity: number
  rainFill: number
  scanlines: boolean
  rain: boolean
  rainSettles: boolean
  rainSettleAfter: number
  rainHours: number
  scale: number
  fontSize: number
  density: (typeof DENSITIES)[number]
  showCost: boolean
  singleKeys: boolean
  menuBarIcon: boolean
  menuBarNames: boolean
  surprises: boolean
  sound: boolean
  volume: number
  startAgent: string
  autoTags: AutoTagRule[]
  checkForUpdates: boolean
  npxPath: string
}

/**
 * Each setting's allowed values, default and explanation. The app's defaults, the defaults file, the editor hints
 * and docs/configuration.md all come from here. After a change, run `npm run docs:config`.
 */
export const CONFIG: { [K in keyof Config]: { schema: z.ZodType<Config[K]>; default: Config[K]; about: string } } = {
  accessible: { schema: z.enum(ACCESSIBLE), default: 'system', about: 'Accessible mode: rain that falls once and then stands still, stronger colours and lines, larger targets, and figures beside the charts. "system" switches it on while the computer asks for more contrast.' },
  accent: { schema: color, default: PRESETS.Phosphor.accent, about: 'The main colour. Every other shade is worked out from it and the background.' },
  background: { schema: color, default: PRESETS.Phosphor.background, about: 'The colour behind everything. A light one works too.' },
  agentColors: { schema: z.record(z.string(), color), default: {}, about: 'Colours for single agents, by agent id. The others follow the accent.' },
  glow: { schema: between(EFFECTS.glow), default: 60, about: 'How much bright text and rain glow, in percent. A light background has no glow.' },
  rainGlyphs: { schema: z.enum(RAIN_GLYPHS), default: 'katakana', about: 'The characters that fall.' },
  agentIcons: { schema: z.boolean(), default: false, about: 'Shows each agent by its icon instead of its letter. An agent without an icon keeps its letter.' },
  columnOrder: { schema: z.enum(COLUMN_ORDERS), default: 'random', about: 'The order of the five columns of a session in the rain: random for each session, or the agent first in all of them.' },
  rainSpeed: { schema: between(EFFECTS.rainSpeed), default: 100, about: 'How fast the rain falls, in percent.' },
  rainDensity: { schema: between(EFFECTS.rainDensity), default: 100, about: 'How close together the streams are, in percent.' },
  rainFill: { schema: between(EFFECTS.rainFill), default: 100, about: 'How much quiet rain fills the space around the sessions, in percent. 0 is none.' },
  scanlines: { schema: z.boolean(), default: true, about: 'Draws the faint lines of an old monitor over the window.' },
  rain: { schema: z.boolean(), default: true, about: 'Whether the rain moves at all.' },
  rainSettles: { schema: z.boolean(), default: false, about: 'Whether the home screen settles into Monitors by itself, instead of falling until you press it.' },
  rainSettleAfter: { schema: between({ min: 1, max: 3600 }), default: 6, about: 'After how many seconds it settles, when rainSettles is true.' },
  rainHours: { schema: between({ min: 1, max: 24 * 7 }), default: 24, about: 'The home screen shows sessions that were active in this many hours.' },
  scale: { schema: between(SCALE), default: 1, about: 'The size of everything in the window, text included. 1 is normal.' },
  fontSize: { schema: between(FONT_SIZE), default: FONT_SIZE.default, about: 'The size of text alone, in pixels. Headings and small print keep their proportion to it.' },
  density: { schema: z.enum(DENSITIES), default: 'default', about: 'How much room each row takes.' },
  showCost: { schema: z.boolean(), default: true, about: 'Whether to show what sessions cost.' },
  singleKeys: { schema: z.boolean(), default: true, about: 'Whether single keys, such as ? for help and 1 for RAIN, do something. They never do while you type.' },
  menuBarIcon: { schema: z.boolean(), default: true, about: 'Whether Operator has an icon in the menu bar of a Mac, which shows when a session waits for you. With it, sessions are still read every 30 seconds while no window is open.' },
  menuBarNames: { schema: z.boolean(), default: false, about: 'Whether the menu of that icon shows the names of sessions, and not only their agent and where they run.' },
  surprises: { schema: z.boolean(), default: true, about: 'A few small surprises, for those who find them. They change nothing and send nothing.' },
  sound: { schema: z.boolean(), default: true, about: 'Whether Operator makes a sound as it starts, as a screen opens and as Downpour turns into Monitors. Accessible mode is silent.' },
  volume: { schema: between(VOLUME), default: 60, about: 'How loud those sounds are, in percent.' },
  startAgent: { schema: z.string(), default: 'all', about: 'The agent that SESSIONS, TOKENS and ACTIVITY show first, by its id, or "all". An id that is not on this computer counts as "all".' },
  autoTags: { schema: z.array(autoTagRule), default: [], about: 'Tags that sessions get from the folder they ran in, or any folder above it. Your own tags stay as they are.' },
  checkForUpdates: { schema: z.boolean(), default: true, about: 'Whether to ask GitHub once a day if there is a new version of Operator.' },
  npxPath: { schema: programPath, default: '', about: 'Where `npx` is, which installs skills. Empty means that Operator looks for it. It comes with Node.js.' },
}

const NAMES = Object.keys(CONFIG) as (keyof Config)[]
/** Chosen together, so a wrong one replaces both. */
const PAIR: (keyof Config)[] = ['accent', 'background']

export const DEFAULT_CONFIG = Object.fromEntries(NAMES.map((name) => [name, CONFIG[name].default])) as unknown as Config

/** A change to some settings from the window. Unlike in the file, a bad value here is refused. */
export const configPatch = z.strictObject(
  Object.fromEntries(NAMES.map((name) => [name, CONFIG[name].schema])) as unknown as { [K in keyof Config]: z.ZodType<Config[K]> },
).partial()
export type ConfigPatch = Partial<Config>

/** The `plugins` entry. Ids are those in the plugins' manifests. */
export interface PluginConfig {
  /** Agents and platforms that are switched off. */
  off: string[]
  /** By platform id. */
  settings: Record<string, SettingValues>
}

const PLUGINS = {
  off: { schema: z.array(z.string()), about: 'Ids of the agents and platforms that are switched off.' },
  settings: {
    schema: z.record(z.string(), z.record(z.string(), z.union([z.string(), z.boolean()]))),
    about: "Each platform's own settings, by platform id.",
  },
}

const fieldSchema = ({ type }: SettingField) => (type === 'toggle' ? z.boolean() : z.string())
/** Whether a value is of the kind that a plugin's setting takes. */
export const fitsField = (field: SettingField, value: unknown): value is string | boolean => fieldSchema(field).safeParse(value).success
const fieldAbout = ({ label, help }: SettingField) => `${label}. ${help ?? ''}`.trim()

const platformsOf = (plugins: PluginManifest[]) =>
  plugins.flatMap(({ contributes }) => contributes.filter((item) => item.kind === 'platform' && item.settings?.length))
    .map((item) => ({ id: item.id, fields: item.kind === 'platform' ? item.settings ?? [] : [] }))

type JsonSchema = Record<string, unknown>
const jsonSchema = (schema: z.ZodType): JsonSchema => {
  const result = z.toJSONSchema(schema) as JsonSchema
  delete result.$schema
  return result
}

const orList = (words: string[]) => (words.length < 2 ? words.join() : `${words.slice(0, -1).join(', ')} or ${words.at(-1)}`)

/** What a setting takes, in words: `a number from 20 to 220`. */
export function allowedBy(schema: z.ZodType): string {
  const words = ({ description, type, enum: choices, minimum, maximum, pattern, additionalProperties, items }: JsonSchema): string => {
    if (description) return description as string
    if (choices) return orList((choices as string[]).map((choice) => JSON.stringify(choice)))
    if (type === 'boolean') return 'true or false'
    if (type === 'number') return `a number from ${minimum} to ${maximum}`
    if (type === 'array') return `a list in [ ], each one ${words(items as JsonSchema)}`
    if (type === 'object') return `names in { }, each with ${words(additionalProperties as JsonSchema)}`
    return pattern ? 'a colour such as "#ffb000"' : 'text in quotes'
  }
  return words(jsonSchema(schema))
}

export interface ConfigProblem {
  /** The setting, with dots for what is inside another. */
  name: string
  kind: 'wrong' | 'unknown'
  given?: unknown
  /** What it takes, in words. */
  expected?: string
  /** What is in use instead. */
  using?: unknown
  /** For a list of rules, which one it is, from 0. `given` and `expected` are about that one. */
  rule?: number
}

export interface ReadConfig { config: Config; plugins: PluginConfig; problems: ConfigProblem[] }

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Reads the file's contents. A wrong value falls back to its own default, and the rest are kept. */
export function readConfig(raw: unknown, plugins: PluginManifest[] = []): ReadConfig {
  const problems: ConfigProblem[] = []
  const given = isObject(raw) ? raw : {}
  const has = (name: string) => Object.hasOwn(given, name)

  const wrong = new Set<keyof Config>(NAMES.filter((name) => has(name) && !CONFIG[name].schema.safeParse(given[name]).success))
  const usesDefault = (name: keyof Config) => !has(name) || wrong.has(name) || (PAIR.includes(name) && PAIR.some((one) => wrong.has(one)))
  const config = Object.fromEntries(NAMES.map((name) => [name, usesDefault(name) ? CONFIG[name].default : given[name]])) as unknown as Config

  // In the order they are in the file.
  for (const [name, value] of Object.entries(given)) {
    if (name === '$schema' || name === '//' || name === 'plugins') continue
    if (!Object.hasOwn(CONFIG, name)) problems.push({ name, kind: 'unknown' })
    else if (wrong.has(name as keyof Config)) {
      const { schema, default: using } = CONFIG[name as keyof Config]
      const rule = schema instanceof z.ZodArray ? schema.safeParse(value).error?.issues[0].path[0] : undefined
      if (typeof rule === 'number') {
        problems.push({ name, kind: 'wrong', rule, given: (value as unknown[])[rule], expected: allowedBy((schema as unknown as z.ZodArray<z.ZodType>).element), using })
      } else problems.push({ name, kind: 'wrong', given: value, expected: allowedBy(schema), using })
    }
  }
  return { config, plugins: readPlugins(has('plugins') ? given.plugins : {}, plugins, problems), problems }
}

function readPlugins(raw: unknown, plugins: PluginManifest[], problems: ConfigProblem[]): PluginConfig {
  const result: PluginConfig = { off: [], settings: {} }
  if (!isObject(raw)) {
    problems.push({ name: 'plugins', kind: 'wrong', given: raw, expected: '"off" and "settings" in { }' })
    return result
  }
  const platforms = new Map(platformsOf(plugins).map(({ id, fields }) => [id, fields]))
  for (const [name, value] of Object.entries(raw)) {
    if (name === 'off') {
      const parsed = PLUGINS.off.schema.safeParse(value)
      if (parsed.success) result.off = parsed.data
      else problems.push({ name: 'plugins.off', kind: 'wrong', given: value, expected: allowedBy(PLUGINS.off.schema), using: [] })
    } else if (name === 'settings') {
      if (!isObject(value)) {
        problems.push({ name: 'plugins.settings', kind: 'wrong', given: value, expected: 'platform ids in { }', using: {} })
        continue
      }
      for (const [id, values] of Object.entries(value)) {
        const where = `plugins.settings.${id}`
        if (!isObject(values)) {
          problems.push({ name: where, kind: 'wrong', given: values, expected: 'settings in { }', using: {} })
          continue
        }
        // A platform that isn't installed here may be on another computer, so its settings are left alone.
        const fields = platforms.get(id)
        result.settings[id] = {}
        for (const [key, own] of Object.entries(values)) {
          const field = fields?.find((one) => one.key === key)
          if (fields && !field) problems.push({ name: `${where}.${key}`, kind: 'unknown' })
          else if (field && !fitsField(field, own)) {
            problems.push({ name: `${where}.${key}`, kind: 'wrong', given: own, expected: allowedBy(fieldSchema(field)), using: field.default })
          } else if (typeof own === 'string' || typeof own === 'boolean') result.settings[id][key] = own
        }
      }
    } else problems.push({ name: `plugins.${name}`, kind: 'unknown' })
  }
  return result
}

const short = (value: unknown) => {
  const text = JSON.stringify(value)
  return text.length > 60 ? `${text.slice(0, 57)}...` : text
}

/** A problem in words, for Settings. */
export function problemText({ name, kind, given, expected, using, rule }: ConfigProblem): string {
  if (kind === 'unknown') return `Operator has no setting called ${name}.`
  if (rule !== undefined) return `Rule ${rule + 1} in ${name} is ${short(given)}. It takes ${expected}. None of the rules are in use until it is fixed.`
  const instead = PAIR.includes(name as keyof Config) ? 'the default accent and background are'
    : using === undefined ? 'its default is' : `${short(using)} is`
  return `${name} is ${short(given)}. It takes ${expected}, so ${instead} in use.`
}

/** The JSON Schema that gives editors each setting's explanation and allowed values. */
export function configSchema(plugins: PluginManifest[]): JsonSchema {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: 'Operator settings',
    type: 'object',
    additionalProperties: false,
    properties: {
      $schema: { type: 'string' },
      '//': { description: 'A note to yourself.' },
      ...Object.fromEntries(NAMES.map((name) => {
        const { schema, about, default: value } = CONFIG[name]
        return [name, { ...jsonSchema(schema), description: about, default: value }]
      })),
      plugins: {
        type: 'object',
        description: 'Which plugins are off, and their own settings.',
        additionalProperties: false,
        properties: {
          off: { ...jsonSchema(PLUGINS.off.schema), description: PLUGINS.off.about, default: [] },
          settings: {
            ...jsonSchema(PLUGINS.settings.schema),
            description: PLUGINS.settings.about,
            properties: Object.fromEntries(platformsOf(plugins).map(({ id, fields }) => [id, {
              type: 'object',
              additionalProperties: false,
              properties: Object.fromEntries(fields.map((field) => [field.key, {
                ...jsonSchema(fieldSchema(field)),
                description: fieldAbout(field),
                ...(field.default === undefined ? {} : { default: field.default }),
              }])),
            }])),
          },
        },
      },
    },
  }
}

/** Every setting with its default, what it takes and what it does. */
export function configDefaults(plugins: PluginManifest[]): Record<string, unknown> {
  return {
    '//': 'Operator writes this file, so edits here do nothing. To change a setting, put its name and a value in config.json, for example "rainSpeed": 140',
    ...Object.fromEntries(NAMES.map((name) => {
      const { schema, about, default: value } = CONFIG[name]
      return [name, { default: value, allowed: allowedBy(schema), about }]
    })),
    plugins: {
      off: { default: [], allowed: allowedBy(PLUGINS.off.schema), about: PLUGINS.off.about },
      settings: Object.fromEntries(platformsOf(plugins).map(({ id, fields }) => [id, Object.fromEntries(fields.map((field) => [field.key, {
        default: field.default ?? null, allowed: allowedBy(fieldSchema(field)), about: fieldAbout(field),
      }]))])),
    },
  }
}

/** docs/configuration.md. */
export function configDocs(): string {
  const code = (value: unknown) => `\`${JSON.stringify(value)}\``
  const rows = [
    ...NAMES.map((name) => [name, CONFIG[name].default, allowedBy(CONFIG[name].schema), CONFIG[name].about] as const),
    ['plugins.off', [], allowedBy(PLUGINS.off.schema), PLUGINS.off.about] as const,
    ['plugins.settings', {}, "see each platform's settings under PLUGINS", PLUGINS.settings.about] as const,
  ]
  return `<!-- Written by \`npm run docs:config\` from core/config.ts. Don't edit it here. -->

# Configuration

Everything you can set in Operator is in one file, \`config.json\`. Settings has a button that opens it. Save the file and the running app follows.

| System | Folder |
|---|---|
| macOS and Linux | \`~/.config/operator/\`, or \`$XDG_CONFIG_HOME/operator/\` |
| Windows | \`%APPDATA%\\Operator\\\` |

Set \`OPERATOR_CONFIG_DIR\` to use another folder. An app opened from the Dock or a menu doesn't see variables set in your shell, so Settings shows the folder it is using.

The file only needs what you want to change:

\`\`\`json
{
  "$schema": "./config.schema.json",
  "accent": "#ffb000",
  "rainSpeed": 140,
  "plugins": {
    "off": ["an-agent/desktop"],
    "settings": { "an-agent/cli": { "folder": "~/somewhere/else" } }
  }
}
\`\`\`

Beside it, Operator writes \`config.defaults.json\`, which lists every setting your version has, and \`config.schema.json\`, which gives explanations in editors that read \`$schema\`. A setting with a wrong value uses its default, and Settings says so. While the file isn't valid JSON, your last good settings stay in use and Operator doesn't write to it.

Don't put passwords or keys in this file.

## Settings

| Name | Default | Takes | What it does |
|---|---|---|---|
${rows.map(([name, value, allowed, about]) => `| \`${name}\` | ${code(value)} | ${allowed} | ${about} |`).join('\n')}
`
}
