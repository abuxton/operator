import { expect, it } from 'vitest'
import { mustBeRead } from './installing'
import type { SkillFact } from './skill-review'
import type { Ratings } from './staging'

const rated: Ratings = { state: 'rated', flagged: false, by: [] }
const fact = (kind: SkillFact['kind']): SkillFact => ({ kind, file: 'SKILL.md', detail: 'x' })

it('asks for a skill to be read when it can run something, was flagged, or was checked by nobody', () => {
  expect(mustBeRead({ ratings: rated, facts: [] })).toBe(false)
  expect(mustBeRead({ ratings: rated, facts: [fact('url')] })).toBe(false)
  for (const kind of ['runs-on-load', 'hooks', 'allowed-tools', 'script'] as const) expect(mustBeRead({ ratings: rated, facts: [fact(kind)] }), kind).toBe(true)
  expect(mustBeRead({ ratings: { ...rated, flagged: true }, facts: [] })).toBe(true)
  expect(mustBeRead({ ratings: { ...rated, state: 'none' }, facts: [] })).toBe(true)
  expect(mustBeRead({ ratings: { ...rated, state: 'not-checked', why: 'folder' }, facts: [] })).toBe(true)
})
