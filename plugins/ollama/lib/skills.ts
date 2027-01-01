import fs from 'node:fs/promises'
import path from 'node:path'
import { skillsFrom, type SkillSource } from '../../../core/skill-folders'

/** Ollama passes over a folder with any other name. */
const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Where Ollama keeps the person's own skills. */
export function ownSkillsDir({ home, env }: { home: string; env: { OLLAMA_SKILLS?: string; XDG_CONFIG_HOME?: string } }): string {
  const [named, config] = [env.OLLAMA_SKILLS, env.XDG_CONFIG_HOME].map((value) => value?.trim())
  if (named) return path.resolve(named)
  return config ? path.join(config, 'ollama', 'skills') : path.join(home, '.ollama', 'skills')
}

/** The skills that Ollama finds, those that win over others of the same name first. It looks only in the folder a chat was opened in, not above it. */
export const ollamaSkills = ({ ownDir, agentsDir }: { ownDir: string; agentsDir: string }) => skillsFrom(async (projectDirs) => {
  const own: SkillSource[] = [ownDir, path.join(agentsDir, 'skills')].map((dir) => ({ dir, scope: 'user' }))
  const sources = [
    ...projectDirs.filter((dir) => path.isAbsolute(dir)).map((dir) => path.resolve(dir)).flatMap((projectDir) => ['.ollama', '.agents']
      .map((name): SkillSource => ({ dir: path.join(projectDir, name, 'skills'), scope: 'project', projectDir }))
      // For someone who works in their home folder, these are still their own.
      .filter(({ dir }) => !own.some((each) => each.dir === dir))),
    ...own,
  ]
  return Promise.all(sources.map(async (source) => ({
    ...source, skip: (await fs.readdir(source.dir).catch(() => [])).filter((name) => !NAME.test(name)).map((name) => name.toLowerCase()),
  })))
})
