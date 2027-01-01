import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { skillDef } from './contract'
import { pluginSkills, projectFolders, readFrontmatter, skillsFrom, type SkillSource } from './skill-folders'

let base: string
beforeEach(async () => { base = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'operator-skills-'))) })
afterEach(async () => { await fs.rm(base, { recursive: true, force: true }) })

const at = (...parts: string[]) => path.join(base, ...parts)
async function put(file: string, text: string | Uint8Array = '') {
  await fs.mkdir(path.dirname(at(file)), { recursive: true })
  await fs.writeFile(at(file), text)
}
const skill = (name: string, description = 'Does a thing.') => `---\nname: ${name}\ndescription: ${description}\n---\n\nSteps.\n`
const reader = (...sources: Partial<SkillSource>[]) =>
  skillsFrom(async () => (sources.length ? sources : [{}]).map((source) => ({ dir: at('skills'), scope: 'user', ...source })))
const list = (...sources: Partial<SkillSource>[]) => reader(...sources).listSkills([])
const only = async () => (await list())[0]

describe('finding skills', () => {
  it('describes each folder with a SKILL.md, and no other', async () => {
    await put('skills/tidy/SKILL.md', skill('tidy-up', 'Tidies.'))
    await put('skills/tidy/scripts/run.sh', 'echo hi\n')
    await put('skills/tidy/.DS_Store', 'x')
    await put('skills/notes/README.md', 'not a skill')
    await put('skills/.hidden/SKILL.md', skill('hidden'))
    await put('skills/SKILL.md', skill('loose'))
    const skills = await list()
    expect(skills).toHaveLength(1)
    expect(skillDef.safeParse(skills[0]).error).toBeUndefined()
    expect(skills[0]).toMatchObject({
      name: 'tidy-up', description: 'Tidies.', scope: 'user', folder: at('skills/tidy'), removable: true,
      files: [{ name: 'SKILL.md' }, { name: 'scripts/run.sh', size: 8 }],
      estimatedTokens: Math.round(skill('tidy-up', 'Tidies.').length / 4),
    })
    expect(skills[0].hash).not.toBe('')
  })

  // Only some disks take SKILL.md and skill.md for the same file. Agents that ask for one then get the other.
  it('reads a skill.md in small letters where the disk makes no difference', async () => {
    await put('skills/small/skill.md', skill('small', 'Is read.'))
    const same = await fs.stat(at('skills/small/SKILL.md')).then(() => true, () => false)
    expect(await list()).toMatchObject(same ? [{ name: 'small', description: 'Is read.', files: [{ name: 'SKILL.md' }] }] : [])
  })

  it('says when a file came here if its own date means nothing, as in an archive', async () => {
    await put('skills/old/SKILL.md', skill('old'))
    await put('skills/new/SKILL.md', skill('new'))
    await fs.utimes(at('skills/old/SKILL.md'), new Date('1980-01-01T00:00:00Z'), new Date('1980-01-01T00:00:00Z'))
    await fs.utimes(at('skills/new/SKILL.md'), new Date('2026-05-01T00:00:00Z'), new Date('2026-05-01T00:00:00Z'))
    const [recent, old] = await list()
    expect(recent.modifiedAt).toBe('2026-05-01T00:00:00.000Z')
    expect(Date.now() - Date.parse(old.modifiedAt)).toBeLessThan(60_000)
  })

  it('is empty, without an error, where there is no such folder', async () => { expect(await list()).toEqual([]) })

  it('lists a linked skill, and says when two are the same folder', async () => {
    await put('shared/tidy/SKILL.md', skill('tidy'))
    await fs.mkdir(at('skills'))
    await fs.symlink(at('shared/tidy'), at('skills/one'))
    await fs.symlink('../shared/tidy', at('skills/two'))
    const [one, two] = await list()
    expect(one.folder).toBe(at('skills/one'))
    expect(one.folderId).toBe(two.folderId)
    expect(one.hash).toBe(two.hash)
    expect(one.refId).not.toBe(two.refId)
  })

  it('reads a folder once when two sources lead to it, for the first of them', async () => {
    await put('skills/tidy/SKILL.md', skill('tidy'))
    await fs.symlink(at('skills'), at('again'))
    expect(await list({}, { dir: at('again'), scope: 'project', projectDir: base })).toMatchObject([{ scope: 'user' }])
  })

  it('marks as removable only what is the person\'s own', async () => {
    for (const scope of ['user', 'synced', 'project', 'plugin', 'managed'] as const) {
      await put(`${scope}/a/SKILL.md`, skill('a'))
      expect((await list({ dir: at(scope), scope }))[0].removable, scope).toBe(scope === 'user' || scope === 'project')
    }
  })

  it('skips the names a source asks it to, in any case', async () => {
    await put('skills/Synced/SKILL.md', skill('x'))
    expect(await list({ skip: ['synced'] })).toEqual([])
  })
})

describe('name and description', () => {
  it.each([
    ['no frontmatter', '# Title\n\nWhat it does.\n', 'folder', 'Title'],
    ['broken frontmatter', '---\nname: [oops\n---\nBody line.\n', 'folder', 'Body line.'],
    ['a colon that YAML refuses', '---\nname: tidy\ndescription: Use when: it is untidy\n---\n', 'tidy', 'Use when: it is untidy'],
    ['text over several lines', '---\nname: tidy\ndescription: >\n  One\n  two\n---\n', 'tidy', 'One two'],
    ['a number', '---\nname: 42\ndescription: ""\n---\n', '42', ''],
    ['hidden characters', '---\nname: "ti\\u202Edy"\ndescription: "a\\u0007b\\u200Bc"\n---\n', 'tidy', 'a bc'],
    ['an empty file', '', 'folder', ''],
  ])('copes with %s', async (_, text, name, description) => {
    await put('skills/folder/SKILL.md', text)
    expect(await only()).toMatchObject({ name, description })
  })

  it('reads the frontmatter only at the very top, and says where the body starts', () => {
    expect(readFrontmatter('\n---\nname: a\n---\n')).toMatchObject({ data: {}, bodyLine: 1 })
    expect(readFrontmatter('---\r\nname: a\r\n---\r\nBody')).toEqual({ data: { name: 'a' }, body: 'Body', bodyLine: 4 })
    expect(readFrontmatter('---\nname: a\n')).toMatchObject({ data: {}, bodyLine: 1 })
  })
})

describe('the hash', () => {
  it('changes with any byte, name or new file, and not when a file is touched', async () => {
    await put('skills/a/SKILL.md', skill('a'))
    await put('skills/a/data/x.txt', 'one')
    const { listSkills } = reader()
    const hash = async () => (await listSkills([]))[0].hash
    const first = await hash()
    await fs.utimes(at('skills/a/data/x.txt'), new Date(), new Date(Date.now() + 60_000))
    expect(await hash()).toBe(first)
    await put('skills/a/data/x.txt', 'onf')
    const second = await hash()
    expect(second).not.toBe(first)
    await fs.rename(at('skills/a/data/x.txt'), at('skills/a/data/y.txt'))
    const third = await hash()
    expect(third).not.toBe(second)
    await put('skills/a/.env', '')
    expect(await hash()).not.toBe(third)
  })

  it('follows where a link leads, without reading it', async () => {
    await put('skills/a/SKILL.md', skill('a'))
    await put('secret', 'one')
    await fs.symlink('../../secret', at('skills/a/link'))
    const first = (await only()).hash
    await put('secret', 'two')
    expect((await only()).hash).toBe(first)
    await fs.rm(at('skills/a/link'))
    await fs.symlink('../../other', at('skills/a/link'))
    expect((await only()).hash).not.toBe(first)
  })

  it('is empty for a skill with too many files or too much in them', async () => {
    await put('skills/many/SKILL.md', skill('many'))
    for (let n = 0; n < 200; n++) await put(`skills/many/f${n}`, 'x')
    await put('skills/big/SKILL.md', skill('big'))
    await put('skills/big/a.txt', 'x'.repeat(5 * 1024 * 1024))
    await put('skills/big/b.txt', 'small')
    const [big, many] = await list()
    expect(many.hash).toBe('')
    expect(many.files).toHaveLength(200)
    expect(big).toMatchObject({ hash: '', files: [{ name: 'SKILL.md' }, { name: 'a.txt', unread: 'too-large' }, { name: 'b.txt' }] })
    expect(big.files[2].unread).toBeUndefined()
  })
})

describe('reading a file', () => {
  it('gives the text of a listed file, and nothing else', async () => {
    await put('skills/a/SKILL.md', skill('a'))
    await put('skills/a/docs/more.md', 'héllo')
    await put('skills/a/pic.png', new Uint8Array([137, 80, 0, 1]))
    await put('skills/a/latin.txt', new Uint8Array([104, 233, 106]))
    await put('skills/a/.git/config', 'url = x')
    await put('outside/id_rsa', 'secret')
    await fs.symlink(at('outside/id_rsa'), at('skills/a/key'))
    await fs.symlink(at('outside'), at('skills/a/folder'))
    await fs.symlink('docs/more.md', at('skills/a/inside.md'))
    await fs.symlink('docs', at('skills/a/same'))
    await fs.symlink('nowhere', at('skills/a/dangling'))
    const { listSkills, readSkillFile } = reader()
    const [{ refId, files }] = await listSkills([])
    expect(Object.fromEntries(files.map(({ name, unread }) => [name, unread]))).toEqual({
      'SKILL.md': undefined, '.git': 'history', dangling: 'no-access', 'docs/more.md': undefined, folder: 'outside',
      'inside.md': undefined, key: 'outside', 'latin.txt': 'binary', 'pic.png': 'binary',
    })
    expect(await readSkillFile(refId, 'docs/more.md')).toBe('héllo')
    expect(await readSkillFile(refId, 'inside.md')).toBe('héllo')
    for (const name of ['../../outside/id_rsa', '../../.ssh/id_rsa', 'key', 'folder/id_rsa', 'pic.png', '.git/config', '.git', 'same/more.md', at('outside/id_rsa'), '']) {
      expect(await readSkillFile(refId, name), name).toBeNull()
    }
    expect(await readSkillFile('nobody', 'SKILL.md')).toBeNull()
  })

  it('refuses a file that became a link to somewhere else since it was listed', async () => {
    await put('skills/a/SKILL.md', skill('a'))
    await put('skills/a/x.txt', 'fine')
    await put('secret', 'secret')
    const { listSkills, readSkillFile } = reader()
    const [{ refId }] = await listSkills([])
    await fs.rm(at('skills/a/x.txt'))
    await fs.symlink(at('secret'), at('skills/a/x.txt'))
    expect(await readSkillFile(refId, 'x.txt')).toBeNull()
  })
})

describe('projectFolders', () => {
  it('goes up to the repository, whether .git is a folder or a file', async () => {
    await fs.mkdir(at('repo/.git'), { recursive: true })
    await fs.mkdir(at('repo/packages/app'), { recursive: true })
    expect(await projectFolders(at('repo/packages/app'))).toEqual([at('repo/packages/app'), at('repo/packages'), at('repo')])
    await put('repo/packages/.git', 'gitdir: elsewhere')
    expect(await projectFolders(at('repo/packages/app'))).toEqual([at('repo/packages/app'), at('repo/packages')])
  })

  it('stays in the folder when there is no repository, and is empty when the folder is gone', async () => {
    await fs.mkdir(at('plain/deep'), { recursive: true })
    expect(await projectFolders(at('plain/deep'))).toEqual([at('plain/deep')])
    expect(await projectFolders(at('gone'))).toEqual([])
    expect(await projectFolders('relative')).toEqual([])
  })
})

describe('pluginSkills', () => {
  const from = async (skills?: unknown) =>
    (await pluginSkills({ root: at('plugin'), pluginName: 'kit', skills })).map(({ dir, single }) => `${path.relative(at('plugin'), dir)}${single ? ' (one)' : ''}`)

  it('takes the usual folder, and those the manifest names inside the plugin', async () => {
    await put('plugin/skills/a/SKILL.md')
    await put('plugin/extra/b/SKILL.md')
    await put('plugin/solo/SKILL.md')
    await put('elsewhere/c/SKILL.md')
    await fs.symlink(at('elsewhere'), at('plugin/linked'))
    expect(await from()).toEqual(['skills'])
    expect(await from('./extra')).toEqual(['skills', 'extra'])
    expect(await from(['./solo', '../elsewhere', './linked', 7, at('elsewhere')])).toEqual(['skills', 'solo (one)'])
  })

  it('takes the plugin itself when it is one skill', async () => {
    await put('plugin/SKILL.md', skill('solo'))
    expect(await from()).toEqual([' (one)'])
    const [source] = await pluginSkills({ root: at('plugin'), pluginName: 'kit' })
    expect(await list(source)).toMatchObject([{ name: 'solo', scope: 'plugin', pluginName: 'kit', folder: at('plugin'), removable: false }])
  })
})
