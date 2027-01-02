import fs from 'node:fs/promises'
import path from 'node:path'
import yaml from 'js-yaml'
import type { SkillDef } from '../../../core/contract'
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

const isText = (value: unknown) => typeof value === 'string'
/** What Copilot 1.0.129 asks of the details in a SKILL.md, when they are there. */
const DETAILS: [name: string, fits: (value: unknown) => boolean, words: string][] = [
  ['name', isText, 'text'],
  ['description', isText, 'text'],
  ['argument-hint', isText, 'text'],
  ['allowed-tools', (value) => isText(value) || (Array.isArray(value) && value.every(isText)), 'text or a list of texts'],
  ['user-invocable', (value) => typeof value === 'boolean', 'true or false'],
]

/** Why Copilot would refuse a skill with this SKILL.md. Undefined when it wouldn't. */
function refusal(text: string, folder: string): string | undefined {
  const details = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?\n)?---[ \t]*(?:\r?\n|$)/.exec(text)
  if (!details) return 'its SKILL.md has no details at the top'
  let data: Json
  try { data = asObject(yaml.load(details[1] ?? '', { schema: yaml.CORE_SCHEMA })) } catch { return 'the details at the top of its SKILL.md can\'t be read' }
  const wrong = DETAILS.find(([name, fits]) => name in data && !fits(data[name]))
  if (wrong) return `${wrong[0]} in its SKILL.md isn't ${wrong[2]}`
  if (!/^[A-Za-z0-9][\w.: -]*$/.test(String(data.name ?? folder).trim())) return 'its name has characters that Copilot doesn\'t allow'
}

/** Says of each skill that Copilot passes over why it does. They have to be in Copilot's order. */
async function withReasons(skills: SkillDef[], { dir, home }: Places): Promise<SkillDef[]> {
  const off = new Set(textsIn((await readJson(path.join(dir, 'settings.json'))).disabledSkills).map((name) => name.toLowerCase()))
  /** The first of each name, in each project and for all of them. */
  const first = new Map<string, string>()
  const said: SkillDef[] = []
  for (const skill of skills) {
    const text = await fs.readFile(path.join(skill.folder, 'SKILL.md'), 'utf8').catch(() => undefined)
    const refused = text === undefined ? undefined : refusal(text, path.basename(skill.folder))
    const name = skill.name.trim().toLowerCase().replaceAll(' ', '-')
    // One that loads in only some projects leaves the name free in the others.
    const before = first.get(`\0${name}`) ?? first.get(`${skill.projectDir ?? ''}\0${name}`)
    const why = refused ? `Copilot refuses it, because ${refused}.`
      : before ? firstOnly(before)
        : off.has(name) ? 'It is switched off in Copilot.' : undefined
    // One that couldn't be read may be refused or not, so it says nothing about the next.
    if (!refused && !before && text !== undefined) {
      const { folder, projectDir } = skill
      const from = [projectDir && { root: projectDir, sign: '' }, { root: home, sign: '~/' }].find((each) => each && isInside(each.root, folder))
      first.set(`${projectDir ?? ''}\0${name}`, (from ? from.sign + path.relative(from.root, folder) : folder).replaceAll(path.sep, '/'))
    }
    said.push(why ? { ...skill, notLoaded: why } : skill)
  }
  return said
}
const firstOnly = (where: string) => `Copilot loads only the first skill of a name${where.length < 200 ? `: ${where}` : ', and another one comes before this'}`

/** The skills that Copilot finds by itself, in its own order, and why it passes over some. Those built into it aren't here. */
export function copilotSkills(places: Places): ReturnType<typeof skillsFrom> {
  const { listSkills, readSkillFile } = foundBy(places)
  return { listSkills: async (projectDirs) => withReasons(await listSkills(projectDirs), places), readSkillFile }
}

const foundBy = ({ dir, agentsDir, home, more = '' }: Places) => skillsFrom(async (projectDirs) => {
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
