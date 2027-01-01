import fs from 'node:fs/promises'
import path from 'node:path'
import { pluginSkills, projectFolders, skillsFrom, type SkillSource } from '../../../core/skill-folders'

type Json = Record<string, unknown>
const asObject = (value: unknown): Json => (value && typeof value === 'object' && !Array.isArray(value) ? value as Json : {})
const textsIn = (value: unknown): string[] => (Array.isArray(value) ? value.filter((each): each is string => typeof each === 'string') : [])

/** Copilot's settings may have comments and commas at the end of a list. */
export function withoutComments(text: string): string {
  const outsideTexts = (from: string, other: string) => from.replace(new RegExp(`("(?:\\\\.|[^"\\\\])*")|${other}`, 'g'), (_, kept?: string) => kept ?? '')
  return outsideTexts(outsideTexts(text, '//[^\\n]*|/\\*[\\s\\S]*?\\*/'), ',(?=\\s*[}\\]])')
}
const readJson = async (file: string): Promise<Json> => {
  try { return asObject(JSON.parse(withoutComments(await fs.readFile(file, 'utf8')))) } catch { return {} }
}
const isFile = (target: string) => fs.stat(target).then((stat) => stat.isFile(), () => false)
const isInside = (root: string, target: string) => target === root || target.startsWith(root + path.sep)

/** The first of these that is there wins. */
const MANIFESTS = ['.plugin/plugin.json', 'plugin.json', '.github/plugin/plugin.json', '.claude-plugin/plugin.json']
const MARKETPLACES = ['.plugin/marketplace.json', 'marketplace.json', '.github/plugin/marketplace.json', '.claude-plugin/marketplace.json']
async function firstOf(root: string, names: string[]): Promise<Json> {
  for (const name of names) if (await isFile(path.join(root, name))) return readJson(path.join(root, name))
  return {}
}

/** How many folders are looked through for skills that are in a folder of their own. */
const MAX_GROUPS = 500

/** Copilot also finds skills that are deeper in a folder, but none inside another skill. So each folder on the way is one to look in. */
async function withGroups(source: SkillSource): Promise<SkillSource[]> {
  if (source.single) return [source]
  const found: SkillSource[] = []
  const seen = new Set<string>()
  const waiting = [source.dir]
  while (waiting.length && found.length < MAX_GROUPS) {
    const dir = waiting.shift()!
    const real = await fs.realpath(dir).catch(() => undefined)
    // A link can lead back to where this has been.
    if (!real || seen.has(real)) continue
    seen.add(real)
    found.push({ ...source, dir })
    for (const entry of (await fs.readdir(dir, { withFileTypes: true }).catch(() => [])).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const inner = path.join(dir, entry.name)
      if (!entry.name.startsWith('.') && !entry.isFile() && !await isFile(path.join(inner, 'SKILL.md'))) waiting.push(inner)
    }
  }
  return found
}

/** A project's folder and those above it: up to its repository, or all of them if it isn't in one. */
async function foldersFor(projectDir: string): Promise<string[]> {
  const folders = await projectFolders(projectDir)
  let top = folders.at(-1)
  if (!top || await fs.lstat(path.join(top, '.git')).then(() => true, () => false)) return folders
  while (top !== path.dirname(top)) folders.push(top = path.dirname(top))
  return folders
}

/** The plugins that are switched on, for the person or only in one of these projects. */
async function pluginSources(dir: string, settings: Json, projects: string[]): Promise<SkillSource[]> {
  const installed = new Map<string, { root: string; on: boolean }>()
  const { installedPlugins } = await readJson(path.join(dir, 'config.json'))
  for (const { name, marketplace, cache_path: root, enabled } of (Array.isArray(installedPlugins) ? installedPlugins : []).map(asObject)) {
    if (typeof name === 'string' && typeof root === 'string') installed.set(marketplace ? `${name}@${marketplace}` : name, { root, on: enabled !== false })
  }
  const own = asObject(settings.enabledPlugins)
  const inProjects = await Promise.all(projects.map(async (projectDir) => ({
    projectDir,
    switches: Object.assign({}, ...await Promise.all(
      ['.claude/settings.json', '.claude/settings.local.json', '.github/copilot/settings.json', '.github/copilot/settings.local.json']
        .map(async (name) => asObject((await readJson(path.join(projectDir, name))).enabledPlugins)),
    )) as Json,
  })))

  /** A plugin from a marketplace that is a folder on this computer is used where it is, and never copied. */
  async function liveRoot(key: string): Promise<string | undefined> {
    const [name, market] = key.split('@')
    const { source, path: root } = asObject(asObject(asObject(settings.extraKnownMarketplaces)[market]).source)
    if (source !== 'directory' || typeof root !== 'string') return undefined
    const { plugins } = await firstOf(root, MARKETPLACES)
    const where = (Array.isArray(plugins) ? plugins : []).map(asObject).find((plugin) => plugin.name === name)?.source
    return typeof where === 'string' ? path.resolve(root, where) : undefined
  }

  const keys = new Set([...installed.keys(), ...[own, ...inProjects.map(({ switches }) => switches)].flatMap(Object.keys)])
  const found: SkillSource[] = []
  for (const key of [...keys].sort()) {
    const root = installed.get(key)?.root ?? await liveRoot(key)
    if (!root) continue
    const everywhere = own[key] !== false && (installed.get(key)?.on ?? own[key] === true)
    const places = everywhere ? [undefined] : inProjects.filter(({ switches }) => switches[key] === true).map(({ projectDir }) => projectDir)
    const { skills } = await firstOf(root, MANIFESTS)
    for (const projectDir of places) {
      const sources = await pluginSkills({ root, pluginName: key.split('@')[0], projectDir, skills })
      // A manifest that names folders means only those.
      const named = (typeof skills === 'string' ? [skills] : textsIn(skills)).filter(Boolean).map((each) => path.resolve(root, each))
      found.push(...sources.filter((source) => !named.length || named.includes(path.resolve(source.dir))))
    }
  }
  return found
}

interface Places {
  /** Copilot's data folder. */
  dir: string
  /** `~/.agents`, which several agents share. */
  agentsDir: string
  home: string
  /** `COPILOT_SKILLS_DIRS`. */
  more?: string
}

/** The skills that Copilot finds by itself, in its own order. Those built into it aren't here. */
export const copilotSkills = ({ dir, agentsDir, home, more = '' }: Places) => skillsFrom(async (projectDirs) => {
  const settings = await readJson(path.join(dir, 'settings.json'))
  const full = (names: string[]) => names.map((name) => name.trim().replace(/^~(?=$|[\\/])/, home)).filter((name) => path.isAbsolute(name)).map((name) => path.resolve(name))
  const own = [path.join(dir, 'skills'), path.join(agentsDir, 'skills')]
  const projects = [...new Set((await Promise.all(projectDirs.map(foldersFor))).flat())]
  const sources: SkillSource[] = [
    ...projects.flatMap((projectDir) => ['.github', '.agents', '.claude']
      .map((name): SkillSource => ({ dir: path.join(projectDir, name, 'skills'), scope: 'project', projectDir }))
      // For someone who works in their home folder these are still their own, and Copilot leaves Claude Code's alone there.
      .filter((source) => ![...own, path.join(home, '.agents', 'skills'), path.join(home, '.claude', 'skills')].includes(source.dir))),
    ...own.map((each): SkillSource => ({ dir: each, scope: 'user' })),
    ...await pluginSources(dir, settings, projects),
    ...await Promise.all(full([...more.split(','), ...textsIn(settings.skillDirectories)])
      .map(async (each): Promise<SkillSource> => ({ dir: each, scope: 'user', ...(await isFile(path.join(each, 'SKILL.md')) && { single: true }) }))),
  ]
  const ignored = full(textsIn(settings.ignoredSkillsLocations))
  return (await Promise.all(sources.map(withGroups))).flat().filter((source) => !ignored.some((root) => isInside(root, source.dir)))
}, { once: true })
