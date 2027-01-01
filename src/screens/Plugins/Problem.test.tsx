import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import type { PluginStatus } from '../../../core/plugins'
import { Problem } from './Problem'
import { helpFor, type SectionId } from './sections'

const text = (over: Partial<PluginStatus>, help?: SectionId) => renderToStaticMarkup(
  <Problem platform={{ name: 'Acme CLI', state: 'unavailable', ...over }} help={help} />,
).replace(/&#x27;/g, "'").replace(/<[^>]+>/g, '|')

it.each<[PluginStatus['problem'], string, string[], string[]]>([
  ['not-installed', 'It looked in /acme', ['Not found on this computer. It looked in /acme', 'CHECK AGAIN'], ['UPDATE CHECK']],
  ['wrong-os', 'Works on macOS only', ['Works on macOS only'], ['CHECK AGAIN', 'UPDATE CHECK', 'Settings']],
  ['no-data', 'It looked in /acme', ['Installed, but nothing recorded yet', 'Start a session and it will appear here'], ['CHECK AGAIN']],
  ['needs-setup', 'Another server uses this port', ['Another server uses this port'], ['CHECK AGAIN']],
  ['unreadable', 'A new format', ["This version stores its data in a way Operator can't read", 'UPDATE CHECK', 'REPORT IT'], ['CHECK AGAIN']],
  [undefined, 'It crashed', ['It crashed'], ['CHECK AGAIN', 'UPDATE CHECK']],
])('gives %s its own words and step', (problem, reason, has, lacks) => {
  const shown = text({ problem, reason })
  for (const words of has) expect(shown).toContain(words)
  for (const words of lacks) expect(shown).not.toContain(words)
})

it('leads to the part of the page that helps', () => {
  expect(text({ problem: 'needs-setup', reason: 'Another server uses this port' }, 'plugin-settings')).toContain('SETTINGS')
  const change = { kind: 'system' as const, title: 't', why: 'w', how: 'h', undo: 'u' }
  const of = (over: Partial<PluginStatus>, requires = [change]) => helpFor({ requires }, { state: 'unavailable', settings: [], ...over })
  expect(of({ problem: 'not-installed' })).toBe('plugin-requirements')
  expect(of({ problem: 'needs-setup', settings: [{ key: 'port', label: 'Port', type: 'text' }] })).toBe('plugin-settings')
  expect(of({ problem: 'needs-setup' })).toBeUndefined()
  expect(of({ state: 'ready', reason: 'Its server is off' })).toBe('plugin-changes')
  expect(of({ state: 'ready', reason: 'Its server is off' }, [])).toBeUndefined()
  expect(of({ state: 'ready' })).toBeUndefined()
})

it('says nothing when nothing is wrong', () => { expect(text({ state: 'ready' })).toBe('') })
