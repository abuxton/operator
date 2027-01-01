import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { skillsFrom } from '../../../core/skill-folders'
import { copilotSkills, withoutComments } from './skills'

let base: string
beforeEach(() => { base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'operator-copilot-skills-'))) })
afterEach(() => fs.rmSync(base, { recursive: true, force: true }))

const at = (...parts: string[]) => path.join(base, ...parts)
function put(file: string, text: string | object = '') {
  fs.mkdirSync(path.dirname(at(file)), { recursive: true })
  fs.writeFileSync(at(file), typeof text === 'string' ? text : JSON.stringify(text))
}
const skill = (...folders: string[]) => folders.forEach((folder) => put(`${folder}/SKILL.md`, `---\nname: ${path.basename(folder)}\ndescription: Does it.\n---\n`))
const skills = (projects: string[] = [], more?: string) =>
  copilotSkills({ dir: at('home/.copilot'), agentsDir: at('home/.agents'), home: at('home'), more }).listSkills(projects.map((name) => at(name)))
const list = async (projects?: string[], more?: string) => (await skills(projects, more))
  .map(({ name, scope, pluginName, projectDir }) => [scope, name, pluginName, projectDir && path.relative(base, projectDir).replaceAll(path.sep, '/')].filter((part) => part !== undefined).join(' '))

it('finds a project\'s, then the person\'s own, but not those of Claude Code', async () => {
  fs.mkdirSync(at('repo/.git'), { recursive: true })
  skill('.github/skills/outside', 'repo/.github/skills/whole', 'repo/app/.github/skills/a', 'repo/app/.agents/skills/b', 'repo/app/.claude/skills/c')
  skill('home/.copilot/skills/own', 'home/.agents/skills/shared', 'home/.claude/skills/not-this')
  expect(await list(['repo/app', 'gone'])).toEqual(['project a repo/app', 'project b repo/app', 'project c repo/app', 'project whole repo', 'user own', 'user shared'])
})

it('looks in every folder above one that isn\'t in a repository', async () => {
  skill('home/work/.github/skills/above', 'home/.agents/skills/shared', 'home/.claude/skills/not-this')
  fs.mkdirSync(at('home/work/notes'))
  expect(await list(['home/work/notes'])).toEqual(['project above home/work', 'user shared'])
})

it('finds skills in folders within folders, but none inside another skill', async () => {
  skill('home/.copilot/skills/group/deeper/nested', 'home/.copilot/skills/top', 'home/.copilot/skills/top/inside', 'home/.copilot/skills/.hidden/not-this')
  fs.symlinkSync(at('home/.copilot/skills'), at('home/.copilot/skills/group/round'), 'junction')
  expect(await list()).toEqual(['user top', 'user nested'])
})

it('reads the folders in the variable and in its settings', async () => {
  skill('home/extra/one', 'single', 'set/two', 'set/off/three')
  put('home/.copilot/settings.json', `{ // mine\n "skillDirectories": [${JSON.stringify(at('set'))},], "ignoredSkillsLocations": [${JSON.stringify(at('set/off'))}] }`)
  expect(await list([], `~/extra, ${at('single')},relative`)).toEqual(['user one', 'user single', 'user two'])
})

it('reads settings with comments, and leaves texts alone', () => {
  expect(JSON.parse(withoutComments('{ "a": "http://x/*y*/,]", /* b */ "c": [1, 2,], // d\n }'))).toEqual({ a: 'http://x/*y*/,]', c: [1, 2] })
})

it('finds those of plugins that are switched on', async () => {
  const plugin = (name: string, more = {}) => ({ name, marketplace: 'shop', cache_path: at('plugins', name), enabled: true, ...more })
  for (const name of ['on', 'off', 'here', 'direct']) skill(`plugins/${name}/skills/${name}-skill`)
  skill('plugins/named/skills/not-this', 'plugins/named/mine/named-skill', 'market/live/skills/live-skill')
  put('plugins/named/.claude-plugin/plugin.json', { skills: './skills' })
  put('plugins/named/plugin.json', { skills: './mine' })
  put('market/.claude-plugin/marketplace.json', { plugins: [{ name: 'live', source: './live' }] })
  put('home/.copilot/config.json', `// Managed.\n${JSON.stringify({ installedPlugins: [plugin('on'), plugin('off'), plugin('here'), plugin('named'), plugin('direct', { marketplace: '' }), plugin('gone'), 'nonsense'] })}`)
  put('home/.copilot/settings.json', {
    enabledPlugins: { 'off@shop': false, 'here@shop': false, 'live@near': true },
    extraKnownMarketplaces: { near: { source: { source: 'directory', path: at('market') } } },
  })
  put('repo/.github/copilot/settings.json', { enabledPlugins: { 'here@shop': true } })
  fs.mkdirSync(at('repo/.git'))
  const everywhere = ['plugin direct-skill direct', 'plugin live-skill live', 'plugin named-skill named', 'plugin on-skill on']
  expect(await list()).toEqual(everywhere)
  expect((await list(['repo'])).sort()).toEqual([...everywhere, 'plugin here-skill here repo'].sort())
})

it('gives a skill that it shares with another agent the same folder id', async () => {
  skill('repo/.claude/skills/shared')
  const [theirs] = await skillsFrom(async () => [{ dir: at('repo/.claude/skills'), scope: 'project' }]).listSkills([at('repo')])
  expect((await skills(['repo']))[0].folderId).toBe(theirs.folderId)
})

it('lists a skill once when its other folders are links to it, as Copilot does', async () => {
  skill('repo/.agents/skills/a', 'home/.agents/skills/b')
  for (const dir of ['repo/.git', 'repo/.claude/skills', 'home/.copilot/skills']) fs.mkdirSync(at(dir), { recursive: true })
  fs.symlinkSync(at('repo/.agents/skills/a'), at('repo/.claude/skills/a'), 'junction')
  fs.symlinkSync(at('home/.agents/skills/b'), at('home/.copilot/skills/b'), 'junction')
  const found = await skills(['repo'])
  expect(found.map(({ name, folder }) => [name, path.relative(base, folder).replaceAll(path.sep, '/')])).toEqual([['a', 'repo/.agents/skills/a'], ['b', 'home/.copilot/skills/b']])
})

it('says which skill of a name Copilot doesn\'t load, and why', async () => {
  fs.mkdirSync(at('repo/.git'), { recursive: true })
  skill('repo/.github/skills/one', 'repo/.agents/skills/one', 'repo/app/.github/skills/one', 'home/.copilot/skills/one', 'home/.agents/skills/one', 'repo/.github/skills/Case', 'repo/.agents/skills/case')
  const all = (await skills(['repo/app'])).map(({ folder, notLoaded }) => [path.relative(base, folder).replaceAll(path.sep, '/'), notLoaded])
  expect(all).toEqual([
    // Someone who works in the folder above gets that folder's.
    ['repo/app/.github/skills/one', undefined],
    ['repo/.github/skills/Case', undefined],
    ['repo/.github/skills/one', undefined],
    ['repo/.agents/skills/case', 'Copilot loads only the first skill of a name: .github/skills/Case'],
    ['repo/.agents/skills/one', 'Copilot loads only the first skill of a name: .github/skills/one'],
    // In other projects this one loads.
    ['home/.copilot/skills/one', undefined],
    ['home/.agents/skills/one', 'Copilot loads only the first skill of a name: ~/.copilot/skills/one'],
  ])
})

it('says which skill Copilot refuses, and loads the next of its name', async () => {
  const own = (name: string, details: string) => put(`home/.copilot/skills/${name}/SKILL.md`, details)
  own('a-list', '---\nname: hint\nargument-hint: [a, b]\n---\n')
  own('bare', 'No details.')
  own('broken', '---\nname: broken\ndescription: one: two: three\n---\n')
  own('invocable', '---\nname: invocable\nuser-invocable: "yes"\n---\n')
  own('number', '---\nname: 9\n---\n')
  own('slash', '---\nname: a/b\n---\n')
  own('tools', '---\nname: tools\nallowed-tools: 5\n---\n')
  own('well', '---\nname: two words\nallowed-tools: [Read]\nmetadata:\n  a: 1\n---\n')
  put('home/.agents/skills/hint/SKILL.md', '---\nname: hint\n---\n')
  const all = Object.fromEntries((await skills()).map(({ folder, notLoaded }) => [path.basename(folder), notLoaded]))
  expect(all).toEqual({
    'a-list': 'Copilot refuses it, because argument-hint in its SKILL.md isn\'t text.',
    bare: 'Copilot refuses it, because its SKILL.md has no details at the top.',
    broken: 'Copilot refuses it, because the details at the top of its SKILL.md can\'t be read.',
    invocable: 'Copilot refuses it, because user-invocable in its SKILL.md isn\'t true or false.',
    number: 'Copilot refuses it, because name in its SKILL.md isn\'t text.',
    slash: 'Copilot refuses it, because its name has characters that Copilot doesn\'t allow.',
    tools: 'Copilot refuses it, because allowed-tools in its SKILL.md isn\'t text or a list of texts.',
  })
})

it('says which skill is switched off, and that it still takes the name', async () => {
  skill('home/.copilot/skills/off', 'home/.agents/skills/off')
  put('home/.copilot/settings.json', { disabledSkills: ['OFF'] })
  expect((await skills()).map(({ notLoaded }) => notLoaded)).toEqual(['It is switched off in Copilot.', 'Copilot loads only the first skill of a name: ~/.copilot/skills/off'])
})
