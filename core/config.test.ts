import { describe, expect, it } from 'vitest'
import { CONFIG, configDefaults, configPatch, configSchema, DEFAULT_CONFIG, problemText, readConfig } from './config'
import type { PluginManifest } from './contract'

const plugins: PluginManifest[] = [{
  id: 'acme', name: 'Acme', version: '1.0.0', contract: 1, main: 'index.js',
  contributes: [
    { kind: 'agent', id: 'acme', name: 'Acme', sigil: 'A' },
    {
      kind: 'platform', id: 'acme/cli', agent: 'acme', surface: 'cli', name: 'Acme CLI',
      settings: [
        { key: 'folder', label: 'Folder', type: 'folder', help: 'Where it looks.' },
        { key: 'quiet', label: 'Quiet', type: 'toggle', default: true },
      ],
    },
    { kind: 'platform', id: 'acme/desktop', agent: 'acme', surface: 'desktop', name: 'Acme desktop' },
  ],
  access: { reads: [], writes: [], network: [] },
}]
const words = (raw: unknown) => readConfig(raw, plugins).problems.map(problemText)

describe('CONFIG', () => {
  it.each(Object.entries(CONFIG))('%s has a default that is allowed, and a sentence about it', (_name, { schema, default: value, about }) => {
    expect(schema.safeParse(value).success).toBe(true)
    expect(about).toMatch(/^[A-Z].*\.$/)
  })
})

describe('readConfig', () => {
  it('gives every default for an empty file', () => {
    expect(readConfig({})).toEqual({ config: DEFAULT_CONFIG, plugins: { off: [], settings: {} }, problems: [] })
    expect(readConfig(undefined).config).toEqual(DEFAULT_CONFIG)
  })

  it('replaces only a wrong value, and says what it takes', () => {
    const { config, problems } = readConfig({ rainSpeed: 'fast', glow: 10 })
    expect(config).toEqual({ ...DEFAULT_CONFIG, glow: 10 })
    expect(problems.map(problemText)).toEqual(['rainSpeed is "fast". It takes a number from 20 to 220, so 100 is in use.'])
  })

  it('names the one rule that is wrong, and uses none of them', () => {
    const good = { folder: '~/work', tags: ['a'] }
    expect(readConfig({ autoTags: [good] }).config.autoTags).toEqual([good])
    for (const bad of [{ folder: 'work', tags: ['a'] }, { folder: '~/work', tags: [] }, { folder: '/work', tags: ['x'.repeat(51)] }, { folder: '/work', tag: 'a' }, 'work']) {
      const { config, problems } = readConfig({ autoTags: [good, bad] })
      expect(config.autoTags).toEqual([])
      expect(problems.map(problemText)).toEqual([expect.stringMatching(/^Rule 2 in autoTags is .* It takes a full folder path.* None of the rules are in use until it is fixed\.$/)])
    }
    expect(words({ autoTags: 'work' })[0]).toMatch(/^autoTags is "work"\. It takes a list in \[ \], each one a full folder path/)
    for (const folder of ['~', '/', 'C:\\', 'c:/work', '~\\work']) expect(readConfig({ autoTags: [{ folder, tags: ['a'] }] }).problems).toEqual([])
  })

  it('reports unknown names, and what only the app may remember', () => {
    const { config, problems } = readConfig({ $schema: './config.schema.json', '//': 'mine', rainSpede: 140, walls: [], constructor: 1 })
    expect(config).toEqual(DEFAULT_CONFIG)
    expect(problems.map(problemText)).toEqual(['rainSpede', 'walls', 'constructor'].map((name) => `Operator has no setting called ${name}.`))
  })

  it('uses one colour with the other default, but a wrong one replaces both', () => {
    expect(readConfig({ accent: '#ffb000' }).config).toEqual({ ...DEFAULT_CONFIG, accent: '#ffb000' })
    expect(readConfig({ accent: 'red', background: '#ffffff' }).config).toEqual(DEFAULT_CONFIG)
    expect(words({ accent: 'red' })).toEqual(['accent is "red". It takes a colour such as "#ffb000", so the default accent and background are in use.'])
  })

  it('keeps what fits of the plugins, and what belongs to plugins that are not here', () => {
    const settings = { 'acme/cli': { folder: '/x', quiet: 'no', fast: true }, 'other/cli': { any: 'x' } }
    const read = readConfig({ plugins: { off: ['acme/desktop'], settings, of: [] } }, plugins)
    expect(read.plugins).toEqual({ off: ['acme/desktop'], settings: { 'acme/cli': { folder: '/x' }, 'other/cli': { any: 'x' } } })
    expect(read.problems.map(problemText)).toEqual([
      'plugins.settings.acme/cli.quiet is "no". It takes true or false, so true is in use.',
      'Operator has no setting called plugins.settings.acme/cli.fast.',
      'Operator has no setting called plugins.of.',
    ])
  })

  it('survives a plugins entry of the wrong shape', () => {
    for (const bad of [7, [], null, { off: 'acme' }, { settings: [] }, { settings: { 'acme/cli': 1 } }]) {
      const read = readConfig({ glow: 5, plugins: bad }, plugins)
      expect(read.config.glow).toBe(5)
      expect(read.problems).toHaveLength(1)
      expect(problemText(read.problems[0])).toContain('It takes')
    }
  })
})

it('refuses bad and unknown values from the window', () => {
  expect(configPatch.safeParse({ density: 'compact' }).success).toBe(true)
  for (const bad of [{ scale: 3 }, { accent: 'red' }, { colour: '#ff0000' }, { walls: [] }]) expect(configPatch.safeParse(bad).success).toBe(false)
})

it('explains every setting in the defaults file and in the editor hints', () => {
  const defaults = configDefaults(plugins)
  expect(defaults.rainSpeed).toEqual({ default: 100, allowed: 'a number from 20 to 220', about: CONFIG.rainSpeed.about })
  expect(defaults.density).toMatchObject({ allowed: '"compact", "default" or "comfortable"' })
  expect(defaults.agentColors).toMatchObject({ allowed: 'names in { }, each with a colour such as "#ffb000"' })
  expect(defaults.plugins).toMatchObject({ settings: { 'acme/cli': { quiet: { default: true, allowed: 'true or false' } } } })
  const { properties } = configSchema(plugins) as { properties: Record<string, object> }
  expect(properties.rainSpeed).toEqual({ type: 'number', minimum: 20, maximum: 220, default: 100, description: CONFIG.rainSpeed.about })
  expect(properties.plugins).toMatchObject({ properties: { settings: { properties: { 'acme/cli': { properties: { folder: { type: 'string', description: 'Folder. Where it looks.' } } } } } } })
  for (const name of Object.keys(CONFIG)) {
    expect(defaults).toHaveProperty(name)
    expect(properties).toHaveProperty(name)
  }
})
