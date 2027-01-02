import fs from 'node:fs/promises'
import path from 'node:path'
import { projectFolders, skillsFrom, type SkillSource } from '../../../core/skill-folders'

// Where Pi looks is in its docs, skills.md, and in its program, core/skills.js and core/package-manager.js (1.12.0, read on 2027-01-02).

const MAX_DEPTH = 6
const MAX_FOLDERS = 500

/** Pi also finds skills that are deeper in a folder, though not inside another skill. So each folder on the way is one to look in. */
async function withInner(source: SkillSource): Promise<SkillSource[]> {
  const found: SkillSource[] = []
  const seen = new Set<string>()
  const waiting = [{ dir: source.dir, depth: 0 }]
  while (waiting.length && found.length < MAX_FOLDERS) {
    const { dir, depth } = waiting.shift()!
    const real = await fs.realpath(dir).catch(() => undefined)
    // A link can lead back to where this has been.
    if (!real || seen.has(real)) continue
    seen.add(real)
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => [])
    if (entries.some(({ name }) => name === 'SKILL.md')) continue
    found.push({ ...source, dir })
    if (depth === MAX_DEPTH) continue
    for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (!entry.name.startsWith('.') && entry.name !== 'node_modules' && !entry.isFile()) waiting.push({ dir: path.join(dir, entry.name), depth: depth + 1 })
    }
  }
  return found
}

interface Places { dir: string; agentsDir: string }

/** The skills that Pi finds by itself. Those of its packages and settings aren't here. */
export const piSkills = ({ dir, agentsDir }: Places) => skillsFrom(async (projectDirs) => {
  const own = [path.join(dir, 'skills'), path.join(agentsDir, 'skills')]
  const inProject = (projectDir: string, name: string): SkillSource => ({ dir: path.join(projectDir, name, 'skills'), scope: 'project', projectDir })
  const around = [...new Set((await Promise.all(projectDirs.map(projectFolders))).flat())]
  const sources: SkillSource[] = [
    ...projectDirs.map((projectDir) => inProject(projectDir, '.pi')),
    // For someone who works in their home folder these are still their own.
    ...around.map((projectDir) => inProject(projectDir, '.agents')).filter((source) => !own.includes(source.dir)),
    ...own.map((each): SkillSource => ({ dir: each, scope: 'user' })),
  ]
  return (await Promise.all(sources.map(withInner))).flat()
}, { once: true })
