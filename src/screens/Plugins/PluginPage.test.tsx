import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import type { PluginList } from '../../../core/plugins'
import { PluginPage } from './PluginPage'

type Plugin = PluginList['plugins'][number]
const need = { title: 'Acme 2', why: 'Nothing shows without it.', how: 'Install it.', undo: 'Remove it.' }
const plugin = (over: Partial<Plugin>): Plugin => ({
  id: 'acme', kind: 'agent', agent: 'acme', name: 'Acme', sigil: 'A', packageId: 'acme', version: '1.0.0', enabled: true, state: 'ready',
  access: { reads: [], writes: [], network: [] }, methods: [], settings: [], values: {}, log: [], sessions: 0, unreadable: 0, ...over,
})
const cli = (over: Partial<Plugin> = {}) => plugin({ id: 'acme/cli', kind: 'platform', name: 'Acme CLI', ...over })
const page = (agent: Plugin, platforms: Plugin[], icons = false) => renderToStaticMarkup(
  <PluginPage agent={agent} icons={icons} platforms={platforms} color="red" act={() => {}} onBack={() => {}} />)
const part = (html: string, id: string) => html.split(`id="plugin-${id}"`)[1].split('</section>')[0]
  .replace(/<[^>]+>/g, '|').replace(/&#x27;/g, "'")

it('makes sense for a plugin that says nothing', () => {
  const html = page(plugin({}), [cli()])
  expect(part(html, 'requirements')).toContain('Nothing to install.')
  expect(part(html, 'changes')).toContain('None needed.')
  expect(part(html, 'settings')).toContain('It has no settings.')
  expect(part(html, 'limits')).toContain('None that we know of.')
  expect(part(html, 'access')).toContain('no files and no network')
  expect(part(html, 'log')).toContain('Nothing yet.')
})

it('puts what is installed apart from what is changed, and marks what is optional', () => {
  const html = page(
    plugin({ requires: [{ ...need, kind: 'install', command: 'brew install acme', undoCommand: 'brew uninstall acme' }, { ...need, kind: 'system', title: 'Recording' }] }),
    [cli({ state: 'unavailable', problem: 'not-installed', requires: [{ ...need, kind: 'install', title: 'Acme 3', optional: true }] }), cli({ id: 'acme/app', name: 'Acme app' })])
  const requirements = part(html, 'requirements')
  for (const words of ['All of Acme', 'Acme 2', 'brew install acme', 'To undo it: Remove it.', 'brew uninstall acme', 'NOT AVAILABLE', 'CHECK AGAIN', 'Nothing else to install.']) expect(requirements).toContain(words)
  expect(requirements).toMatch(/Acme 3\| OPTIONAL/)
  expect(requirements).not.toContain('Recording')
  expect(part(html, 'changes')).toContain('Recording')
  expect(part(html, 'changes')).not.toContain('Acme 2')
})

it('says why one is offline, and lists the variables it reads', () => {
  const access = { reads: ['~/.acme'], writes: [], network: [], env: [{ name: 'ACME_HOME', use: 'Where its data is.' }] }
  const html = page(plugin({ access }), [cli({ access, reason: 'Its server is off' })])
  expect(part(html, 'requirements')).toMatch(/OFFLINE[^]*Its server is off/)
  expect(part(html, 'requirements')).not.toContain('READY')
  expect(part(html, 'access')).toMatch(/Reads: ~\/\.acme[^]*ACME_HOME[^]*Where its data is\./)
})

it("shows the agent's icon to those who chose icons, and its letter to everyone else", () => {
  const icon = 'M0 0h1v1z'
  expect(page(plugin({ icon }), [cli()], true)).toContain(icon)
  expect(page(plugin({ icon }), [cli()])).toContain('>A</b>')
  expect(page(plugin({}), [cli()], true)).toContain('>A</b>')
})
