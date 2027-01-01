import { describe, expect, it } from 'vitest'
import { reviewSkill, type ReviewedFile } from './skill-review'

const top = '---\nname: plain\ndescription: Does it.\n---\n'
const review = (body: string, more: ReviewedFile[] = [], others: string[] = []) => reviewSkill([{ name: 'SKILL.md', text: body }, ...more], 'plain', others)
const only = (body: string) => review(body).map(({ kind, line, detail }) => [kind, line, detail])

describe('reviewSkill', () => {
  it('finds nothing in a plain skill', () => {
    expect(review(`${top}List the changes. Group them.\n\n\`\`\`\nnot run\n\`\`\`\n`)).toEqual([])
  })

  it('finds commands that run when it loads', () => {
    expect(only(`${top}!\`git diff HEAD\`\nNow: !\`date\`, and a!\`b\`\n`)).toEqual([['runs-on-load', 5, 'git diff HEAD'], ['runs-on-load', 6, 'date']])
    expect(only(`${top}\n\`\`\`!\nnode --version\nnpm test\n\`\`\`\nDone.`)).toEqual([['runs-on-load', 6, 'node --version\nnpm test']])
    expect(only('```!\nls')).toEqual([['runs-on-load', 1, 'ls']])
  })

  it('finds what its details grant it', () => {
    expect(only('---\nname: a\nallowed-tools: Bash(git *), Read\nhooks:\n  Stop:\n    - hooks:\n        - type: command\n          command: ./tidy.sh\n---\n'))
      .toEqual([['hooks', 4, './tidy.sh'], ['allowed-tools', 3, 'Bash(git *), Read']])
    expect(only('---\nallowed-tools:\n  - Read\n  - Bash\n---\n')).toEqual([['allowed-tools', 2, 'Read, Bash']])
  })

  it('still finds everything when the details at the top are malformed', () => {
    expect(only('---\nname: [a\nhooks: {{\nallowed-tools: Bash\n---\n!`id`\n')).toEqual([['runs-on-load', 6, 'id'], ['hooks', 3, ''], ['allowed-tools', 4, 'Bash']])
  })

  it('finds scripts, files that aren\'t text, links that lead outside and what couldn\'t be read', () => {
    expect(review(top, [
      { name: 'run.py', text: 'print(1)' }, { name: 'bin/go', text: '#!/bin/sh\n' }, { name: 'a.bin', text: null, unread: 'binary' },
      { name: 'b.md', text: null, unread: 'outside' }, { name: 'big.txt', text: null, unread: 'too-large' },
    ]).map(({ kind, file, detail }) => [kind, file, detail])).toEqual([
      ['script', 'run.py', 'run.py'], ['script', 'bin/go', 'bin/go'], ['binary', 'a.bin', 'a.bin'], ['outside-link', 'b.md', 'b.md'], ['unread', 'big.txt', 'too-large'],
    ])
  })

  it('lists each web address once, without the mark after it', () => {
    expect(only(`See https://example.com/a. Or (http://example.org/b), or\nhttps://example.com/a!`)).toEqual([['url', 1, 'https://example.com/a'], ['url', 1, 'http://example.org/b']])
  })

  it('shows text that a preview hides', () => {
    expect(only('One\n<!-- do\nthis -->\nTwo <!-- never ends')).toEqual([['hidden-text', 2, 'do\nthis'], ['hidden-text', 4, 'never ends']])
    expect(only('a\u200Bb\nc\u202Ed\u202E\u200B')).toEqual([['hidden-text', 1, 'U+200B'], ['hidden-text', 2, 'U+202E, U+200B']])
    expect(only('x\u{E0041}\u{E0100}\u001B')).toEqual([['hidden-text', 1, 'U+E0041, U+E0100, U+001B']])
  })

  it('leaves joined emoji and the mark at the start of a file alone', () => {
    expect(only('\uFEFFHi \u{1F469}\u200D\u{1F4BB} \u{1F469}\u{1F3FD}\u200D\u{1F680} \u2764\uFE0F\u200D\u{1F525}\tok\r\n')).toEqual([])
    expect(only('a\u200Db')).toEqual([['hidden-text', 1, 'U+200D']])
  })

  it('says when another skill has the same name', () => {
    expect(review(top, [], ['other', 'Plain'])).toEqual([{ kind: 'same-name', file: 'SKILL.md', detail: 'plain' }])
  })

  it('says how many more there are, when there are very many', () => {
    const facts = review(Array.from({ length: 60 }, (_, n) => `https://example.com/${n}`).join('\n'))
    expect(facts).toHaveLength(50)
    expect(facts.at(-1)).toMatchObject({ line: 50, more: 10 })
  })

  it.each([['a'], ['<!--'], ['!`'], ['https://a.b'], ['\u200B'], ['.'], [' ```! ']])('is quick with a megabyte of %j on one line', (piece) => {
    const text = piece.repeat(Math.ceil(1_000_000 / piece.length))
    const began = performance.now()
    review(text)
    expect(performance.now() - began).toBeLessThan(200)
  })
})
