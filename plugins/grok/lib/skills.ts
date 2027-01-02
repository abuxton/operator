import fs from 'node:fs/promises'
import path from 'node:path'
import { projectFolders, skillsFrom, type SkillSource } from '../../../core/skill-folders'

// Where Grok looks is in its guide, 08-skills.md, and in its source, xai-grok-agent/src/prompt/skills.rs (read on 2027-01-02).

const NAMES = ['.grok', '.agents', '.claude', '.cursor']
const MAX_DEPTH = 5
const MAX_FOLDERS = 500

/** Grok also finds skills that are deeper in a folder, and in the folder of another skill. So each folder on the way is one to look in. */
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
    found.push({ ...source, dir })
    if (depth === MAX_DEPTH) continue
    for (const entry of (await fs.readdir(dir, { withFileTypes: true }).catch(() => [])).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (!entry.name.startsWith('.') && !entry.isFile()) waiting.push({ dir: path.join(dir, entry.name), depth: depth + 1 })
    }
  }
  return found
}

interface Places { dir: string; agentsDir: string; home: string }

/** The skills that Grok finds by itself. Those of its plugins aren't here, nor the ones it comes with. */
export const grokSkills = ({ dir, agentsDir, home }: Places) => skillsFrom(async (projectDirs) => {
  const own = [path.join(dir, 'skills'), path.join(agentsDir, 'skills'), path.join(home, '.claude', 'skills'), path.join(home, '.cursor', 'skills')]
  const projects = [...new Set((await Promise.all(projectDirs.map(projectFolders))).flat())]
  const sources: SkillSource[] = [
    ...projects.flatMap((projectDir) => NAMES.map((name): SkillSource => ({ dir: path.join(projectDir, name, 'skills'), scope: 'project', projectDir })))
      // For someone who works in their home folder these are still their own.
      .filter((source) => !own.includes(source.dir)),
    ...own.map((each): SkillSource => ({ dir: each, scope: 'user' })),
  ]
  return (await Promise.all(sources.map(withInner))).flat()
}, { once: true })
