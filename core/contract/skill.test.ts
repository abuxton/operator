import { expect, it } from 'vitest'
import { parseSkills, type SkillDef } from '.'

const skill = (over: Partial<SkillDef> = {}): SkillDef => ({
  refId: 'a', folderId: 'f', name: 'tidy', description: '', scope: 'user', folder: '/x/tidy', files: [{ name: 'SKILL.md', size: 1 }],
  estimatedTokens: 1, modifiedAt: '2027-01-01T10:00:00.000Z', hash: 'h', removable: true, ...over,
})

it('keeps the valid skills and names what is wrong with the others', () => {
  const { skills, problems } = parseSkills([skill(), skill({ name: 'again' }), skill({ refId: '../b' }), { refId: 'c' }, null, skill({ refId: 'd' })])
  expect(skills.map(({ refId, name }) => `${refId} ${name}`)).toEqual(['a tidy', 'd tidy'])
  expect(problems).toHaveLength(4)
  expect(problems[0]).toBe('a: reported twice')
  expect(parseSkills('nonsense')).toMatchObject({ skills: [], problems: [expect.any(String)] })
})
