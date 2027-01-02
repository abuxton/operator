import { describe, expect, it } from 'vitest'
import { fromOwner, isNamed, maybeOwner, mergeFound, ownersFor, questionsFor, readFound, searchWords, type FoundSkill } from './skills-search'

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
    ['i need to be able to teach', 'teach'],
    ['I need a skill to be able to teach', 'teach'],
    ['to be able to teach', 'teach'],
    ['Teach me harbour skills', 'harbour skills'],
    ['teach me how to juggle', 'juggle'],
    ['teach me', 'teach me'],
    ['teach', 'teach'],
    ['needlework', 'needlework'],
    ['something', ''],
    ['a skill', ''],
    ['a skill to', ''],
    ['', ''],
  ])('%s: %s', (typed, words) => expect(searchWords(typed)).toBe(words))
  it('stays short', () => expect(searchWords('x'.repeat(500))).toHaveLength(200))
})

describe('questionsFor', () => {
  it.each([
    ['add shields and badges to a readme', ['add shields and badges to a readme', 'shields', 'badges', 'readme']],
    ['review a migration', ['review a migration', 'review', 'migration']],
    ['React', ['React']],
    ['a linter', ['a linter', 'linter']],
    ['make it do that', ['make it do that']],
    ['tests, tests and Tests', ['tests, tests and Tests', 'tests']],
    ['guns, lots of c++ and node.js', ['guns, lots of c++ and node.js', 'guns', 'lots', 'c++', 'node.js']],
  ])('%s', (words, asked) => expect(questionsFor(words)).toEqual(asked))
  it('asks at most five', () => expect(questionsFor('alpha beta gamma delta epsilon zeta')).toHaveLength(5))
})

const from = (source: string, id: string): FoundSkill => ({ id, name: id, source, installs: 1, page: '' })

describe('ownersFor', () => {
  it.each([
    ['harbour shield skill', [{ owner: 'harbour', words: 'shield' }, { owner: 'shield', words: 'harbour' }]],
    ['harbour skills', [{ owner: 'harbour', words: 'harbour' }]],
    ["the shields skill from @harbour's repo", [{ owner: 'shields', words: 'harbour' }, { owner: 'harbour', words: 'shields' }]],
    ['c++ node.js', []],
    ['add shields and badges to a readme file', []],
  ])('%s', (words, owners) => expect(ownersFor(words)).toEqual(owners))
})

describe('fromOwner', () => {
  const found = [from('Harbour/kit', 'shields-badges'), from('harbour/kit', 'docs'), from('tidewater/kit', 'shield')]
  it("keeps the person's own that are named after another word", () => expect(fromOwner(found, { owner: 'harbour', words: 'shield' }).map(({ id }) => id)).toEqual(['shields-badges']))
  it('keeps all of theirs when only they were named', () => expect(fromOwner(found, { owner: 'harbour', words: 'harbour' })).toHaveLength(2))
})

describe('maybeOwner', () => {
  it('takes the word that found nothing', () => expect(maybeOwner('harbour shield skill', [from('tidewater/kit', 'shields')])).toBe('harbour'))
  it('asks nothing when every word found something, or for a whole sentence', () => {
    expect(maybeOwner('harbour shield skill', [from('harbour/kit', 'shields')])).toBeUndefined()
    expect(maybeOwner('teach', [from('tidewater/kit', 'teach')])).toBeUndefined()
    expect(maybeOwner('alpha beta gamma delta', [])).toBeUndefined()
  })
})

describe('isNamed', () => {
  const named = (name: string, word: string) => isNamed({ id: name, name }, word)
  it('takes a name with the word in it, in another form too', () => {
    for (const [name, word] of [['shields-badges', 'badge'], ['badge-maker', 'badges'], ['test-writer', 'testing'], ['reactflow', 'React'], ['node-js-tips', 'node.js'], ['nodejs-tips', 'node.js'], ['ui-kit', 'ui'], ['api-style', 'APIs']]) expect(named(name, word), `${name}, ${word}`).toBe(true)
  })
  it('leaves out one that only looks a little like it', () => {
    for (const [name, word] of [['clover', 'plover'], ['build-tools', 'ui'], ['existing-tests', 'nonexistent'], ['anything', '!!!']]) expect(named(name, word), `${name}, ${word}`).toBe(false)
  })
})

describe('mergeFound', () => {
  const found = (id: string, installs = 1): FoundSkill => ({ id, name: id, source: 'harbour/kit', installs, page: '' })
  const ids = (...answers: FoundSkill[][]) => mergeFound(answers).map(({ id }) => id)
  it('puts first what several of the words found, and near the top', () => {
    expect(ids([found('docs'), found('readme')], [found('shields'), found('armour')], [found('medals'), found('pins'), found('shields')], [found('readme')])).toEqual(['readme', 'shields', 'docs', 'medals', 'armour', 'pins'])
  })
  it('keeps the order of a single answer', () => expect(ids([found('b', 1), found('a', 9)])).toEqual(['b', 'a']))
  it('puts the one that is installed more often first when they are level', () => expect(ids([found('b', 1)], [found('a', 9)])).toEqual(['a', 'b']))
  it('keeps the first 25', () => expect(ids(Array.from({ length: 20 }, (_, n) => found(`a${n}`)), Array.from({ length: 20 }, (_, n) => found(`b${n}`)))).toHaveLength(25))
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
