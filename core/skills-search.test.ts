import { describe, expect, it } from 'vitest'
import { readFound, searchWords } from './skills-search'

describe('searchWords', () => {
  it.each([
    ['a skill to review a migration', 'review a migration'],
    ['something that writes tests', 'writes tests'],
    ['skills for React', 'React'],
    ['the skill about Ports', 'Ports'],
    ['  … a skill with charts. ', 'charts'],
    ['a linter', 'a linter'],
    ['to do lists', 'to do lists'],
    ['skill-creator', 'skill-creator'],
    ['something', ''],
    ['a skill', ''],
    ['a skill to', ''],
    ['', ''],
  ])('%s: %s', (typed, words) => expect(searchWords(typed)).toBe(words))
  it('stays short', () => expect(searchWords('x'.repeat(500))).toHaveLength(200))
})

describe('readFound', () => {
  const skill = (over = {}) => ({ id: 'harbour/kit/anchor', name: 'anchor', source: 'harbour/kit', installs: 12, ...over })
  it('takes what the tool could install', () => {
    expect(readFound({ skills: [skill()] })).toEqual([{ id: 'anchor', name: 'anchor', source: 'harbour/kit', installs: 12, page: 'https://skills.sh/harbour/kit/anchor' }])
  })
  it('leaves out a source or a name that the tool could misread, and what is only half there', () => {
    const odd = [skill({ source: '--global' }), skill({ id: 'harbour/kit/-rf', name: '-rf' }), skill({ source: 'example.com' }), skill({ id: 'harbour/kit/<b>' }), skill({ installs: undefined }), 'nonsense']
    expect(readFound({ skills: [...odd, skill()] })).toHaveLength(1)
  })
  it('shows a name without characters that hide or turn text', () => {
    expect(readFound({ skills: [skill({ name: 'an\u202Echor\u001B[31m <img>' })] })[0].name).toBe('anchor[31m <img>')
  })
  it('refuses an answer in another form', () => {
    for (const answer of [null, [], { skills: 'none' }, { error: 'x' }]) expect(() => readFound(answer)).toThrow("doesn't know")
  })
  it('keeps the first 25', () => expect(readFound({ skills: Array.from({ length: 40 }, () => skill()) })).toHaveLength(25))
})
