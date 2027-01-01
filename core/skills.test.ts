import { describe, expect, it } from 'vitest'
import { countSkills, filterSkills, isCalled, NO_SKILL_FILTER, type Skill } from './skills'

const skill = (name: string, over: Partial<Skill> = {}): Skill => ({
  key: `acme:${name}`, agent: 'acme', name, description: '', scope: 'user', folderId: name, places: ['global'], files: 1, review: 'never', facts: 0, ...over,
} as Skill)
const all = [
  skill('tidy', { description: 'Sorts the tests' }),
  skill('deploy', { scope: 'plugin', pluginName: 'harbour', review: 'reviewed' }),
  skill('tidy', { key: 'other:tidy', agent: 'other', scope: 'project', review: 'changed' }),
]
const keys = (over: Partial<typeof NO_SKILL_FILTER>) => filterSkills(all, { ...NO_SKILL_FILTER, ...over }).map(({ key }) => key)

it('counts skills that share a folder once', () => {
  expect(countSkills(all)).toBe(2)
  expect(countSkills([])).toBe(0)
})

describe('filterSkills', () => {
  it('keeps everything until something is chosen', () => expect(keys({})).toHaveLength(3))
  it('looks for every word in the name and the description, in any order and case', () => {
    expect(keys({ text: ' TESTS tidy ' })).toEqual(['acme:tidy'])
    expect(keys({ text: 'tidy deploy' })).toEqual([])
  })
  it('keeps what fits every choice', () => {
    expect(keys({ agent: 'other' })).toEqual(['other:tidy'])
    expect(keys({ scope: 'plugin' })).toEqual(['acme:deploy'])
    expect(keys({ review: 'changed' })).toEqual(['other:tidy'])
    expect(keys({ agent: 'acme', review: 'changed' })).toEqual([])
  })
})

it('knows a plugin\'s skill by both of its names', () => {
  expect(isCalled(all[1], 'deploy')).toBe(true)
  expect(isCalled(all[1], 'harbour:deploy')).toBe(true)
  expect(isCalled(all[1], 'port:deploy')).toBe(false)
  expect(isCalled(all[0], 'harbour:tidy')).toBe(false)
})
