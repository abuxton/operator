import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { skillsFrom } from '../../../core/skill-folders'
import { ollamaSkills, ownSkillsDir } from './skills'

let base: string
beforeEach(() => { base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'operator-model-skills-'))) })
afterEach(() => fs.rmSync(base, { recursive: true, force: true }))

const at = (...parts: string[]) => path.join(base, ...parts)
function skill(folder: string, description = 'Does it.') {
  fs.mkdirSync(at(folder), { recursive: true })
  fs.writeFileSync(at(folder, 'SKILL.md'), `---\nname: ${path.basename(folder)}\ndescription: ${description}\n---\nSteps.\n`)
}
const skills = (...projects: string[]) => ollamaSkills({ ownDir: at('home/.ollama/skills'), agentsDir: at('home/.agents') }).listSkills(projects.map((name) => at(name)))

it('finds all four folders, those that win first, and keeps one that another hides', async () => {
  skill('repo/.ollama/skills/a', 'The one that wins.')
  skill('repo/.agents/skills/b')
  skill('home/.ollama/skills/a', 'The hidden one.')
  skill('home/.agents/skills/c')
  expect((await skills('repo')).map(({ scope, name, description }) => [scope, name, description])).toEqual([
    ['project', 'a', 'The one that wins.'], ['project', 'b', 'Does it.'], ['user', 'a', 'The hidden one.'], ['user', 'c', 'Does it.'],
  ])
})

it('looks neither above the project nor at names that Ollama passes over', async () => {
  skill('repo/.ollama/skills/above')
  skill('repo/app/.ollama/skills/Not_This')
  skill('repo/app/.ollama/skills/this-one')
  expect((await skills('repo/app')).map(({ name }) => name)).toEqual(['this-one'])
})

it('takes the home folder\'s as the person\'s own, also when they work there', async () => {
  skill('home/.ollama/skills/own')
  expect(await skills('home')).toMatchObject([{ scope: 'user', name: 'own' }])
})

it('knows where the person\'s own are', () => {
  expect(ownSkillsDir({ home: '/home/dev', env: {} })).toBe(path.join('/home/dev', '.ollama', 'skills'))
  expect(ownSkillsDir({ home: '/home/dev', env: { XDG_CONFIG_HOME: '/config' } })).toBe(path.join('/config', 'ollama', 'skills'))
  expect(ownSkillsDir({ home: '/home/dev', env: { XDG_CONFIG_HOME: '/config', OLLAMA_SKILLS: '/mine' } })).toBe(path.resolve('/mine'))
})

it('gives a skill that it shares with another agent the same folder id', async () => {
  skill('repo/.agents/skills/shared')
  const [theirs] = await skillsFrom(async () => [{ dir: at('repo/.agents/skills'), scope: 'project' }]).listSkills([at('repo')])
  expect((await skills('repo'))[0].folderId).toBe(theirs.folderId)
})
