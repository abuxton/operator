// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { claudeSkills } from './skills'

let base: string
beforeEach(() => { base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'operator-claude-skills-'))) })
afterEach(() => fs.rmSync(base, { recursive: true, force: true }))

const at = (...parts: string[]) => path.join(base, ...parts)
function put(file: string, text: string | object = '') {
  fs.mkdirSync(path.dirname(at(file)), { recursive: true })
  fs.writeFileSync(at(file), typeof text === 'string' ? text : JSON.stringify(text))
}
const skill = (folder: string) => put(`${folder}/SKILL.md`, `---\nname: ${path.basename(folder)}\ndescription: Does it.\n---\n`)
const list = async (...projects: string[]) =>
  (await claudeSkills({ dir: at('home'), managedDir: at('managed') }).listSkills(projects.map((name) => at(name))))
    .map(({ name, scope, pluginName, projectDir }) => [scope, name, pluginName, projectDir && path.relative(base, projectDir).replaceAll(path.sep, '/')].filter((part) => part !== undefined).join(' '))

it('finds the person\'s own, their account\'s and their organisation\'s', async () => {
  skill('home/skills/own')
  skill('home/skills/synced/org-1/from-account')
  skill('home/skills/synced/.bucket/not-this')
  skill('managed/from-work')
  expect(await list()).toEqual(['user own', 'synced from-account', 'managed from-work'])
})

it('finds a project\'s, in its folder and those above it up to the repository', async () => {
  fs.mkdirSync(at('repo/.git'), { recursive: true })
  skill('.claude/skills/outside')
  skill('repo/.claude/skills/whole')
  skill('repo/app/.claude/skills/part')
  fs.mkdirSync(at('repo/api'))
  expect(await list('repo/app', 'repo/api', 'gone')).toEqual(['project part repo/app', 'project whole repo'])
})

it('takes the home folder\'s skills as the person\'s own, also when they work there', async () => {
  skill('place/.claude/skills/own')
  const { listSkills } = claudeSkills({ dir: at('place/.claude'), managedDir: at('managed') })
  expect(await listSkills([at('place')])).toMatchObject([{ scope: 'user', name: 'own' }])
})

it('finds those of plugins that are installed and switched on', async () => {
  for (const name of ['on', 'off', 'here', 'quiet', 'catalogue']) skill(`cache/${name}/skills/${name}-skill`)
  skill('cache/on/more/extra')
  put('cache/on/.claude-plugin/plugin.json', { name: 'on', skills: './more' })
  put('home/plugins/installed_plugins.json', {
    version: 2,
    plugins: {
      'on@shop': [{ scope: 'user', installPath: at('cache/on') }],
      'off@shop': [{ scope: 'user', installPath: at('cache/off') }],
      'here@shop': [{ scope: 'project', projectPath: at('repo'), installPath: at('cache/here') }],
      'quiet@shop': [{ scope: 'local', projectPath: at('repo'), installPath: at('cache/quiet') }],
      'gone@shop': [{ scope: 'user', installPath: at('cache/gone') }],
      'odd@shop': 'nonsense',
    },
  })
  put('home/settings.json', { enabledPlugins: { 'on@shop': true, 'off@shop': false } })
  put('repo/.claude/settings.json', { enabledPlugins: { 'here@shop': true, 'quiet@shop': true } })
  put('repo/.claude/settings.local.json', { enabledPlugins: { 'quiet@shop': false } })
  fs.mkdirSync(at('repo/.git'))
  fs.mkdirSync(at('repo/app'))
  expect(await list()).toEqual(['plugin on-skill on', 'plugin extra on'])
  expect(await list('repo/app')).toEqual(['plugin here-skill here repo', 'plugin on-skill on', 'plugin extra on'])
})

it('finds those of plugins from the account, only the newest of each', async () => {
  for (const [n, version] of ['old', 'new'].entries()) {
    skill(`home/plugins/synced/org/${version}/skills/${version}-skill`)
    put(`home/plugins/synced/org/${version}/.claude-plugin/plugin.json`, { name: 'kit' })
    fs.utimesSync(at(`home/plugins/synced/org/${version}`), n + 1, n + 1)
  }
  expect(await list()).toEqual(['plugin new-skill kit'])
})

it('leaves out a plugin from the account that is switched off', async () => {
  for (const name of ['on', 'off']) {
    skill(`home/plugins/synced/org/${name}/skills/${name}-skill`)
    put(`home/plugins/synced/org/${name}/.claude-plugin/plugin.json`, { name })
  }
  put('home/settings.json', { enabledPlugins: { 'off@synced': false, 'on@elsewhere': false } })
  expect(await list()).toEqual(['plugin on-skill on'])
})
