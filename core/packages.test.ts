import { expect, it } from 'vitest'
import { coverReviews, type Package } from './packages'
import type { Skill } from './skills'

const skill = (over: Partial<Skill> = {}) => ({ key: 'a', agent: 'acme', name: 'anchor', scope: 'plugin', pluginName: 'kit', places: ['global'], review: 'never', ...over }) as Skill
const kit = (over: Partial<Package> = {}) => ({ key: 'k', agent: 'acme', name: 'kit', places: ['global'], review: 'reviewed', ...over }) as Package
const state = (one: Skill, ...packages: Package[]) => coverReviews([one], packages)[0]

it('counts a skill as reviewed once the package that brought it is', () => {
  expect(state(skill(), kit())).toMatchObject({ review: 'reviewed', reviewedWith: 'kit' })
  expect(state(skill({ review: 'changed' }), kit())).toMatchObject({ review: 'reviewed' })
})
it('leaves every other skill as it is', () => {
  for (const one of [skill({ pluginName: undefined, scope: 'user' }), skill({ pluginName: 'other' }), skill({ agent: 'other' }), skill({ places: ['shop'] })]) expect(state(one, kit())).toBe(one)
  expect(state(skill(), kit({ review: 'changed' })).review).toBe('never')
})
it('can\'t tell which of two packages of one name it came from, so both have to be reviewed', () => {
  expect(state(skill(), kit(), kit({ key: 'k2', review: 'never' })).review).toBe('never')
  expect(state(skill(), kit(), kit({ key: 'k2' })).review).toBe('reviewed')
})
