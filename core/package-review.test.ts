import { expect, it } from 'vitest'
import type { PackageContents } from './contract'
import { reviewPackage } from './package-review'

const file = (name: string, text: string | null = '') => ({ name, size: 1, text, ...(text === null && { unread: 'binary' as const }) })
const contents = (over: Partial<PackageContents>): PackageContents => ({ name: 'kit', description: '', files: [], hash: 'h', runs: [], parts: [], brings: [], updatesItself: false, ...over })
const said = (given: PackageContents) => reviewPackage(given).map(({ kind, file: where, line, detail }) => `${kind} ${where}:${line ?? ''} ${detail}`)

it('puts what runs first, each with its line', () => {
  expect(said(contents({
    files: [file('hooks.json', '{\n  "command": "./a \\"b\\".sh"\n}'), file('bin/fmt', '#!/bin/sh\n')],
    runs: [{ kind: 'hook', name: 'Stop', command: './a "b".sh', file: 'hooks.json' }, { kind: 'program', name: 'fmt', command: 'bin/fmt', file: 'bin/fmt' }],
  }))).toEqual(['package-hook hooks.json:2 Stop: ./a "b".sh', 'package-program bin/fmt: bin/fmt'])
})

it('reviews each skill, command and agent as a skill, and every other file too', () => {
  const facts = said(contents({
    files: [
      file('skills/anchor/SKILL.md', '---\nname: anchor\nallowed-tools: Bash(rm *)\n---\n!`git log`\n'), file('skills/anchor/run.sh', 'x'),
      file('commands/cast.md', 'Now:\n!`git push`\n'), file('lib/tool.py', 'x'), file('a.bin', null), file('README.md', 'See https://example.com/x'),
    ],
    parts: [{ kind: 'skill', name: 'anchor', file: 'skills/anchor/SKILL.md' }, { kind: 'command', name: 'cast', file: 'commands/cast.md' }],
  }))
  expect(facts).toEqual([
    'runs-on-load skills/anchor/SKILL.md:5 git log',
    'runs-on-load commands/cast.md:2 git push',
    expect.stringMatching(/^allowed-tools skills\/anchor\/SKILL\.md:3 /),
    expect.stringMatching(/^script skills\/anchor\/run\.sh/),
    expect.stringMatching(/^script lib\/tool\.py/),
    expect.stringMatching(/^binary a\.bin/),
    expect.stringMatching(/^url README\.md:1 /),
  ])
})
