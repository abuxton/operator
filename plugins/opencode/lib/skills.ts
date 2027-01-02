import fs from 'node:fs/promises'
import path from 'node:path'
import { projectFolders, skillsFrom, type SkillSource } from '../../../core/skill-folders'

// Where OpenCode looks is in its source, packages/core/src/config/discovery.ts and config/plugin/skill.ts and skill-scan.ts (9c9c777e, read on 2027-01-02).

const INSIDE = [['.opencode', 'skill'], ['.opencode', 'skills'], ['.agents', 'skills'], ['.claude', 'skills']]
const MAX_DEPTH = 6
const MAX_FOLDERS = 500

/** OpenCode also finds skills that are deeper in a folder, though not inside another skill. So each folder on the way is one to look in. */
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

interface Places { configDir: string; agentsDir: string; home: string }

/** The skills that OpenCode finds by itself. Those that `opencode.json` adds aren't here, nor the ones it comes with. */
export const openCodeSkills = ({ configDir, agentsDir, home }: Places) => skillsFrom(async (projectDirs) => {
  const own = [path.join(configDir, 'skill'), path.join(configDir, 'skills'), path.join(agentsDir, 'skills'), path.join(home, '.claude', 'skills')]
  const projects = [...new Set((await Promise.all(projectDirs.map(projectFolders))).flat())]
  const sources: SkillSource[] = [
    ...projects.flatMap((projectDir) => INSIDE.map((names): SkillSource => ({ dir: path.join(projectDir, ...names), scope: 'project', projectDir })))
      // For someone who works in their home folder these are still their own.
      .filter((source) => !own.includes(source.dir)),
    ...own.map((each): SkillSource => ({ dir: each, scope: 'user' })),
  ]
  return (await Promise.all(sources.map(withInner))).flat()
}, { once: true })
