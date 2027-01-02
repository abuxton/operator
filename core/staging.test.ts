import { describe, expect, it } from 'vitest'
import { leftOut, ratingsOf, sourceLinks } from './staging'

const github = { kind: 'github', source: 'abuxton/skills' } as const

describe('ratingsOf', () => {
  const flagged = {
    gen: 'safe', socket: '2 alerts', snyk: 'high', flagged: true, details: 'https://skills.sh/abuxton/skills',
    findings: [
      { provider: 'Socket', status: 'warn', severity: 'medium', summary: '2 alerts reported.', reviewUrl: 'https://skills.sh/abuxton/skills/one/security/socket' },
      { provider: 'Snyk', status: 'fail', severity: 'high', summary: 'Runs what it downloads.', reviewUrl: 'javascript:alert(1)' },
    ],
  }
  const of = (security: Parameters<typeof ratingsOf>[0]['security'], over: Partial<Parameters<typeof ratingsOf>[0]> = {}) => ratingsOf({ security, source: github, said: '', env: {}, ...over })

  it('says who said what, and what was flagged', () => {
    expect(of(flagged)).toEqual({
      state: 'rated', flagged: true,
      by: [
        { name: 'Gen Agent Trust Hub', result: 'safe' },
        { name: 'Socket', result: '2 alerts', summary: '2 alerts reported.', link: 'https://skills.sh/abuxton/skills/one/security/socket' },
        // Only an address at skills.sh becomes a link.
        { name: 'Snyk', result: 'high', summary: 'Runs what it downloads.' },
      ],
    })
  })
  it('doesn\'t say the same twice', () => {
    const said = (summary: string) => of({ gen: 'safe', socket: '0 alerts', snyk: 'Medium Risk', flagged: false, findings: [{ provider: 'Snyk', summary }] }).by[2].summary
    expect(said('Risk: MEDIUM · 1 issue')).toBe('1 issue')
    expect(said('Risk: MEDIUM')).toBeUndefined()
    expect(said('Risk: HIGH · 1 issue')).toBe('Risk: HIGH · 1 issue')
  })
  it('keeps clean, none and not checked apart', () => {
    expect(of({ gen: 'safe', socket: '0 alerts', snyk: 'low', flagged: false })).toMatchObject({ state: 'rated', flagged: false })
    expect(of(null)).toEqual({ state: 'none', flagged: false, by: [] })
    expect(of(null, { source: { kind: 'folder', source: '/work/skills' } })).toMatchObject({ state: 'not-checked', why: 'folder' })
    expect(of(null, { source: { kind: 'git', source: 'https://gitlab.com/a/b' } })).toMatchObject({ state: 'not-checked', why: 'host' })
    expect(of(null, { said: '!  [SKILLS_AUDIT_SKIPPED] Skipped security assessments for abuxton/skills: GitHub did not confirm' })).toMatchObject({ state: 'not-checked', why: 'not-confirmed' })
    expect(of(null, { env: { DO_NOT_TRACK: '1' } })).toMatchObject({ state: 'not-checked', why: 'switched-off' })
    expect(of(null, { env: { DISABLE_TELEMETRY: 'true' } })).toMatchObject({ state: 'not-checked', why: 'switched-off' })
    expect(of(null, { env: { DO_NOT_TRACK: '0' } })).toMatchObject({ state: 'none' })
  })
})

describe('sourceLinks', () => {
  it('leads to the repository, and to the folder as it was fetched', () => {
    expect(sourceLinks(github, 'abc123', 'skills/shields/SKILL.md'))
      .toEqual({ repository: 'https://github.com/abuxton/skills', folder: 'https://github.com/abuxton/skills/tree/abc123/skills/shields' })
    expect(sourceLinks({ kind: 'git', source: 'https://gitlab.com/group/sub/repo.git' }, 'abc123', 'my skills/one/SKILL.md'))
      .toEqual({ repository: 'https://gitlab.com/group/sub/repo', folder: 'https://gitlab.com/group/sub/repo/-/tree/abc123/my%20skills/one' })
  })
  it('leaves out what isn\'t known', () => {
    expect(sourceLinks(github, undefined, undefined)).toEqual({ repository: 'https://github.com/abuxton/skills' })
    expect(sourceLinks(github, undefined, 'a/SKILL.md')?.folder).toBe('https://github.com/abuxton/skills/tree/HEAD/a')
    expect(sourceLinks({ kind: 'github', source: 'https://github.com/abuxton/skills/tree/main/shields' }, 'abc', 'SKILL.md'))
      .toEqual({ repository: 'https://github.com/abuxton/skills', folder: 'https://github.com/abuxton/skills/tree/abc' })
    expect(sourceLinks(github, 'abc', '../../x/SKILL.md')).toEqual({ repository: 'https://github.com/abuxton/skills' })
    expect(sourceLinks({ kind: 'git', source: 'https://git.example.com/a/b' }, 'abc', 'x/SKILL.md')).toBeNull()
    expect(sourceLinks({ kind: 'folder', source: '/work' }, undefined, undefined)).toBeNull()
  })
})

it('lists what the tool left out, without where it was copied to', () => {
  const said = ['!  [SKILLS_SKILL_SKIPPED] ⚠ Skipped /tmp/skills-fcrdbh/skills/plain/SKILL.md — missing required frontmatter field(s): name, description', '|',
    '!  [SKILLS_SYMLINK_OUTSIDE_SKILL] Skipping symlink that points outside the skill directory: /tmp/skills-fcrdbh/skills/leak/out.txt',
    '!  [SKILLS_BROKEN_SYMLINK] Skipping broken symlink: /work/mine/skills/leak/gone.txt', '!  [SKILLS_OTHER] Something else'].join('\n')
  const coloured = said.replaceAll('[SKILLS', '\u001B[33m[SKILLS').replaceAll('] ', ']\u001B[39m ')
  expect(leftOut(coloured, github)).toEqual(leftOut(said, github))
  expect(leftOut(said, { kind: 'folder', source: '/work/mine' })).toEqual([
    { file: 'skills/plain/SKILL.md', why: 'details' }, { file: 'skills/leak/out.txt', why: 'outside' }, { file: 'skills/leak/gone.txt', why: 'broken' },
  ])
})
