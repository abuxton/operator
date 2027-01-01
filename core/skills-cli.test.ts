import { describe, expect, it } from 'vitest'
import { isSkillName, parseSource, readResult, skillsCommand, SKILLS_VERSION } from './skills-cli'

describe('parseSource', () => {
  it.each([
    ['abuxton/skills', 'github', 'abuxton/skills'],
    [' https://github.com/abuxton/skills ', 'github', 'abuxton/skills'],
    ['https://github.com/abuxton/skills.git', 'github', 'abuxton/skills'],
    ['https://github.com/abuxton/skills/tree/main/shields', 'github', 'https://github.com/abuxton/skills/tree/main/shields'],
    ['https://gitlab.com/group/sub/repo', 'git', 'https://gitlab.com/group/sub/repo'],
    ['/work/my skills', 'folder', '/work/my skills'],
    ['~/skills', 'folder', '/home/demo/skills'],
  ])('reads %s', (text, kind, source) => expect(parseSource(text, '/home/demo')).toEqual({ kind, source }))

  it.each([
    '', '--help', '-g', '; rm -rf ~', 'owner', 'owner/repo extra', 'owner/..', '../skills', 'skills/../..', 'owner/--all', 'http://example.com/a/b', 'https://name:secret@example.com/a/b',
    'https://example.com/a/b?token=1', 'https://example.com/a/b#c', 'git@github.com:a/b.git', 'file:///etc', '/work/\u0000x', 'https://',
  ])('refuses %j', (text) => expect(parseSource(text, '/home/demo')).toHaveProperty('problem'))
})

it('takes only plain names, so that none is an option or a pattern', () => {
  for (const name of ['shields', 'review-a-migration', 'v1.2_x', '7zip']) expect(isSkillName(name), name).toBe(true)
  for (const name of ['-g', '--all', '*', 'a*', 'a b', 'A', '../x', '.hidden', '', 'a'.repeat(65), '{a,b}']) expect(isSkillName(name), name).toBe(false)
})

describe('skillsCommand', () => {
  const START = `skills@${SKILLS_VERSION}`
  it('names each skill and each agent, and always says where', () => {
    expect(skillsCommand({ do: 'add', source: 'abuxton/skills', skills: ['one', 'two'], agents: ['acme', 'other'], everywhere: false }).args)
      .toEqual(['-y', START, 'add', 'abuxton/skills', '--skill', 'one', '--skill', 'two', '-a', 'acme', '-a', 'other', '-p', '-y', '--json', '--no-telemetry'])
    expect(skillsCommand({ do: 'add', source: 'abuxton/skills', skills: ['one'], agents: ['acme'], everywhere: true }).args).toContain('-g')
  })
  it('fetches a whole collection, also what is deep inside', () => {
    expect(skillsCommand({ do: 'stage', source: '/work/my skills' }).args)
      .toEqual(['-y', START, 'add', '/work/my skills', '--skill', '*', '--full-depth', '-a', 'universal', '-p', '-y', '--json', '--no-telemetry'])
  })
  it('checks, updates and removes by name', () => {
    expect(skillsCommand({ do: 'check', skills: [], everywhere: true }).args.slice(2)).toEqual(['check', '-g', '--json', '--no-telemetry'])
    expect(skillsCommand({ do: 'update', skills: ['one'], everywhere: false }).args.slice(2)).toEqual(['update', 'one', '-p', '-y', '--json', '--no-telemetry'])
    expect(skillsCommand({ do: 'remove', skills: ['one'], everywhere: true }).args.slice(2)).toEqual(['remove', 'one', '-g', '-y', '--json', '--no-telemetry'])
  })
  it('shows a command that can be pasted into a terminal', () => {
    expect(skillsCommand({ do: 'stage', source: "/work/it's mine" }).shown)
      .toBe(`npx -y ${START} add '/work/it'\\''s mine' --skill '*' --full-depth -a universal -p -y --json --no-telemetry`)
  })
  it('refuses a name or an agent that could be something else, and a change to nothing', () => {
    expect(() => skillsCommand({ do: 'remove', skills: ['--all'], everywhere: true })).toThrow()
    expect(() => skillsCommand({ do: 'update', skills: [], everywhere: true })).toThrow()
    expect(() => skillsCommand({ do: 'remove', skills: [], everywhere: true })).toThrow()
    expect(() => skillsCommand({ do: 'add', source: 'a/b', skills: ['x'], agents: [], everywhere: true })).toThrow()
    expect(() => skillsCommand({ do: 'add', source: 'a/b', skills: ['x'], agents: ['*'], everywhere: true })).toThrow()
    expect(() => skillsCommand({ do: 'add', source: '-g', skills: ['x'], agents: ['acme'], everywhere: true })).toThrow()
  })
})

describe('readResult', () => {
  const added = { name: 'one', status: 'installed', source: 'a/b', ref: null, hash: 'ab', path: '/x/one', scope: 'project', agents: ['Acme'], mode: 'copy', security: null }
  it('reads each skill, whatever the exit code', () => {
    const out = JSON.stringify([added, { name: 'two', status: 'skipped', reason: 'No matching skill found in source' }])
    expect(readResult('add', { code: 1, stdout: out, stderr: '' })).toMatchObject([{ name: 'one', status: 'installed', path: '/x/one' }, { name: 'two', status: 'skipped' }])
  })
  it('gives the reason when nothing could be done', () => {
    expect(() => readResult('add', { code: 1, stdout: '[{"status":"failed","error":"Local path does not exist: /x"}]', stderr: '' })).toThrow('Local path does not exist: /x')
  })
  it('says what came instead, without the colours of a terminal', () => {
    expect(() => readResult('check', { code: 1, stdout: '', stderr: 'one\ntwo\nthree\n\u001B[31mnpm error\u001B[39m 404\u0007\n\n' })).toThrow('three\nnpm error 404')
    expect(() => readResult('check', { code: 0, stdout: 'hello', stderr: '' })).toThrow('hello')
    expect(() => readResult('check', { code: 0, stdout: '', stderr: '' })).toThrow('skills check gave no answer')
    expect(() => readResult('check', { code: 0, stdout: '[{"name":"one","status":"nonsense"}]', stderr: '' })).toThrow()
  })
  it('reads what check, update and remove say', () => {
    const read = (what: 'check' | 'update' | 'remove', item: object) => readResult(what, { code: 0, stdout: JSON.stringify([item]), stderr: '' })
    expect(read('check', { name: 'one', scope: 'project', source: 'a/b', status: 'outdated', hash: 'a', latestHash: 'b', modified: true })).toMatchObject([{ status: 'outdated', modified: true }])
    expect(read('update', { name: 'one', scope: 'global', source: 'a/b', status: 'up_to_date', hash: 'a' })).toHaveLength(1)
    expect(read('remove', { name: 'one', status: 'removed', source: 'a/b', sourceType: 'github', path: '/x', scope: 'global', agents: [], keptByAgents: ['Acme'] })).toHaveLength(1)
  })
})
