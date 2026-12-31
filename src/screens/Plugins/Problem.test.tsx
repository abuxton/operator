import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import type { PluginStatus } from '../../../core/plugins'
import { Problem } from './Problem'

const field = { key: 'port', label: 'Port', type: 'text' as const }
const text = (over: Partial<PluginStatus>) => renderToStaticMarkup(
  <Problem platform={{ name: 'Acme CLI', state: 'unavailable', settings: [field], ...over }} />,
).replace(/&#x27;/g, "'").replace(/<[^>]+>/g, '|')

it.each<[PluginStatus['problem'], string, string[], string[]]>([
  ['not-installed', 'It looked in /acme', ['Not found on this computer. It looked in /acme', 'CHECK AGAIN'], ['UPDATE CHECK']],
  ['wrong-os', 'Works on macOS only', ['Works on macOS only'], ['CHECK AGAIN', 'UPDATE CHECK', 'Settings']],
  ['no-data', 'It looked in /acme', ['Installed, but nothing recorded yet', 'Start a session and it will appear here'], ['CHECK AGAIN']],
  ['needs-setup', 'Another server uses this port', ['Another server uses this port', 'under Settings'], ['CHECK AGAIN']],
  ['unreadable', 'A new format', ["This version stores its data in a way Operator can't read", 'UPDATE CHECK', 'REPORT IT'], ['CHECK AGAIN']],
  [undefined, 'It crashed', ['It crashed'], ['CHECK AGAIN', 'UPDATE CHECK']],
])('gives %s its own words and step', (problem, reason, has, lacks) => {
  const shown = text({ problem, reason })
  for (const words of has) expect(shown).toContain(words)
  for (const words of lacks) expect(shown).not.toContain(words)
})

it('says nothing when nothing is wrong', () => { expect(text({ state: 'ready' })).toBe('') })
