import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { PLATFORM_RESULTS } from './contract'
import { pluginTables, tablesOf, undescribed, withTables } from './plugin-reference'

const shape = () => tablesOf([z.object({
  size: z.number().describe('How big | wide.'),
  parts: z.array(z.object({ name: z.string().max(5).optional() })).min(1).describe('Its parts.'),
  other: z.object({ on: z.boolean().describe('On.') }).meta({ id: 'Other' }).optional().describe('Another.'),
  gone: z.never().optional(),
}).meta({ id: 'Thing' })])
const places = (...names: string[]) => names.map((name) => `### ${name}\n\n<!-- fields: ${name} -->\n<!-- /fields -->\n`).join('\n')

describe('the reference for plugins', () => {
  it('has a description for every field of the contract', () => {
    expect(undescribed(pluginTables())).toEqual([])
  })

  it('names a field without one, inside another too', () => {
    expect(undescribed(shape())).toEqual(['Thing.parts[].name'])
  })

  it('writes a table for each schema with an id, and nothing new the second time', () => {
    const text = withTables(places('Thing', 'Other'), shape())
    expect(text).toContain('| `size` | Yes | number | How big \\| wide. |')
    expect(text).toContain('| `parts` | Yes | list of object (at least 1 of them) | Its parts. |')
    expect(text).toContain('| `parts[].name` |  | text, at most 5 characters |  |')
    expect(text).toContain('| `other` |  | [Other](#other) | Another. |')
    expect(text).toContain('| `on` | Yes | true or false | On. |')
    expect(text).not.toContain('gone')
    expect(withTables(text, shape())).toBe(text)
  })

  it('says when a table has no place, and a place no table', () => {
    expect(() => withTables(places('Thing'), shape())).toThrow('no place for Other')
    expect(() => withTables(places('Thing', 'Other', 'Nothing'), shape())).toThrow('Nothing')
  })

  it('describes every method of a platform', () => {
    const text = readFileSync('docs/plugins/reference.md', 'utf8')
    for (const method of Object.keys(PLATFORM_RESULTS)) expect(text, method).toMatch(new RegExp(`^### \`${method}\\(`, 'm'))
  })
})
