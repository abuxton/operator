import fs from 'node:fs/promises'
import path from 'node:path'
import { projectFolders, skillsFrom, type SkillSource } from '../../../core/skill-folders'

// Where Codex looks is in its source, codex-rs/ext/skills/src/host_roots.rs (read on 2026-12-28).

const MAX_DEPTH = 6
const MAX_FOLDERS = 500
const isFile = (target: string) => fs.stat(target).then((stat) => stat.isFile(), () => false)

/** Codex also finds skills that are deeper in a folder, but none inside another skill. So each folder on the way is one to look in. */
async function withGroups(source: SkillSource): Promise<SkillSource[]> {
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
      const inner = path.join(dir, entry.name)
      if (!entry.name.startsWith('.') && !entry.isFile() && !await isFile(path.join(inner, 'SKILL.md'))) waiting.push({ dir: inner, depth: depth + 1 })
    }
  }
  return found
}

interface Places { dir: string; agentsDir: string; systemDir: string }

/** The skills that Codex finds by itself. Those of its plugins aren't here, nor the ones it comes with. */
export const codexSkills = ({ dir, agentsDir, systemDir }: Places) => skillsFrom(async (projectDirs) => {
  const own = [path.join(agentsDir, 'skills'), path.join(dir, 'skills')]
  const projects = [...new Set((await Promise.all(projectDirs.map(projectFolders))).flat())]
  const sources: SkillSource[] = [
    ...projects.flatMap((projectDir) => ['.agents', '.codex'].map((name): SkillSource => ({ dir: path.join(projectDir, name, 'skills'), scope: 'project', projectDir })))
      // For someone who works in their home folder these are still their own.
      .filter((source) => !own.includes(source.dir)),
    ...own.map((each): SkillSource => ({ dir: each, scope: 'user' })),
    { dir: systemDir, scope: 'managed' },
  ]
  return (await Promise.all(sources.map(withGroups))).flat()
}, { once: true })
