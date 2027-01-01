// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import yaml from 'js-yaml'
import type { SkillDef, SkillFile, SkillMethods } from './contract'

/** A folder that holds skills, one folder each. */
export interface SkillSource {
  dir: string
  scope: SkillDef['scope']
  projectDir?: string
  pluginName?: string
  /** Names in it that aren't skills, in lower case. */
  skip?: string[]
  /** The folder is itself a skill. */
  single?: boolean
}

const MAIN = 'SKILL.md'
const MAX_FILES = 200
const MAX_BYTES = 5 * 1024 * 1024
/** How much of a folder is looked at, files and folders together. */
const MAX_ENTRIES = 2000

/** A date before this is none: archives and package tools write 1970, 1980 or 1985. */
const FIRST_DATE = Date.UTC(1990, 0, 1)
/** When a file last changed, or when it came here if its own date says nothing. */
const changedAt = ({ mtimeMs, ctimeMs }: { mtimeMs: number; ctimeMs: number }) => (mtimeMs < FIRST_DATE ? ctimeMs : mtimeMs)

const idOf = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 24)
const byCode = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
const isInside = (root: string, target: string) => {
  const way = path.relative(root, target)
  return way !== '..' && !way.startsWith(`..${path.sep}`) && !path.isAbsolute(way)
}
const isFolder = (target: string) => fs.stat(target).then((stat) => stat.isDirectory(), () => false)
const isFile = (target: string) => fs.stat(target).then((stat) => stat.isFile(), () => false)
const exists = (target: string) => fs.lstat(target).then(() => true, () => false)

/** What stands between the `---` lines at the top of a SKILL.md. Without any, or if it can't be made out, `data` is empty. */
export function readFrontmatter(text: string): { data: Record<string, unknown>; body: string; bodyLine: number } {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)
  const end = lines[0].trimEnd() === '---' ? lines.findIndex((line, n) => n > 0 && line.trimEnd() === '---') : -1
  if (end < 0) return { data: {}, body: lines.join('\n'), bodyLine: 1 }
  const inner = lines.slice(1, end)
  return { data: parseYaml(inner), body: lines.slice(end + 1).join('\n'), bodyLine: end + 2 }
}

function parseYaml(lines: string[]): Record<string, unknown> {
  try {
    const data = yaml.load(lines.join('\n'), { schema: yaml.CORE_SCHEMA })
    return data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : {}
  } catch {
    // Often only a colon in a description without quotes. What is plainly on one line can still be read.
    return Object.fromEntries(lines.flatMap((line) => {
      const found = /^([\w-]+):\s+([^\s[\]{}|>&*!%@`].*)$/.exec(line)
      return found ? [[found[1], found[2].trim().replace(/^(['"])(.*)\1$/, '$2')]] : []
    }))
  }
}

/** One line, without characters that hide or turn text round. */
const plain = (value: unknown, most: number) =>
  (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : '')
    .replace(/\p{Cf}/gu, '').replace(/[\p{Cc}\s]+/gu, ' ').trim().slice(0, most)

interface Found { name: string; size: number; changed: number; mark: string; link?: string; unread?: SkillFile['unread'] }

/** Everything in a skill's folder, without reading any of it. */
async function walk(root: string, { most = MAX_FILES, skip = [] as string[] } = {}): Promise<{ found: Found[]; whole: boolean }> {
  const found: Found[] = []
  let left = Math.max(MAX_ENTRIES, most)

  async function look(name: string): Promise<void> {
    const full = path.join(root, name)
    const stat = await fs.lstat(full)
    const entry = { name, size: 0, changed: changedAt(stat), mark: '' }
    if (path.posix.basename(name) === '.git') {
      found.push({ ...entry, unread: 'history' })
    } else if (stat.isSymbolicLink()) {
      const link = await fs.readlink(full)
      const target = await fs.realpath(full).catch(() => undefined)
      if (!isInside(root, target ?? path.resolve(path.dirname(full), link))) found.push({ ...entry, link, unread: 'outside' })
      else if (!target) found.push({ ...entry, link, unread: 'no-access' })
      else {
        const real = await fs.stat(target)
        // What a link to a folder holds is listed where it really is.
        if (real.isFile()) found.push({ ...entry, link, size: real.size, changed: changedAt(real), mark: `${real.mtimeMs} ${real.ctimeMs}` })
      }
    } else if (stat.isDirectory()) await into(name)
    else if (stat.isFile()) found.push({ ...entry, size: stat.size, mark: `${stat.mtimeMs} ${stat.ctimeMs}` })
    // A pipe or a device: opening one could wait for ever.
    else found.push({ ...entry, unread: 'no-access' })
  }

  async function into(folder: string): Promise<void> {
    let names: string[]
    try { names = (await fs.readdir(path.join(root, folder))).sort(byCode) } catch {
      found.push({ name: folder, size: 0, changed: 0, mark: '', unread: 'no-access' })
      return
    }
    for (const name of names) {
      const inner = folder ? `${folder}/${name}` : name
      if (name === '.DS_Store' || skip.includes(inner)) continue
      if (--left < 0) return
      // It can go away while this looks.
      await look(inner).catch(() => found.push({ name: inner, size: 0, changed: 0, mark: '', unread: 'no-access' }))
    }
  }

  await into('')
  // Where the disk makes no difference, an agent that asks for SKILL.md gets skill.md.
  if (!found.some(({ name }) => name === MAIN) && await isFile(path.join(root, MAIN))) {
    const main = found.find(({ name }) => name.toLowerCase() === MAIN.toLowerCase())
    if (main) main.name = MAIN
  }
  found.sort((a, b) => Number(b.name === MAIN) - Number(a.name === MAIN) || byCode(a.name, b.name))
  return { found, whole: left >= 0 && found.length <= most }
}

/** The text in these bytes. Null when they aren't text. */
function textOf(bytes: Uint8Array): string | null {
  if (bytes.includes(0)) return null
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { return null }
}

type Contents = Pick<SkillDef, 'name' | 'description' | 'files' | 'estimatedTokens' | 'hash'>

/** Reads files that were found. The hash is empty when there is more than this reads. */
async function readAll(root: string, { found, whole }: Awaited<ReturnType<typeof walk>>, { most = MAX_FILES, bytes: limit = MAX_BYTES } = {}): Promise<{ files: (SkillFile & { text: string | null })[]; hash: string }> {
  const marks: string[] = []
  const files: (SkillFile & { text: string | null })[] = []
  let left = limit
  let complete = whole
  for (const { name, size, link, unread: why } of found.slice(0, most)) {
    let text: string | null = null
    let unread = why
    let mark = link ?? ''
    if (!unread && size > left) {
      unread = 'too-large'
      complete = false
    }
    if (!unread) {
      try {
        const bytes = await fs.readFile(path.join(root, name))
        left -= bytes.length
        mark += `\0${createHash('sha256').update(bytes).digest('hex')}`
        text = textOf(bytes)
        if (text === null) unread = 'binary'
      } catch { unread = 'no-access' }
    }
    files.push({ name, size, ...(unread && { unread }), text })
    marks.push(JSON.stringify([name, unread ?? '', mark]))
  }
  return { files, hash: complete ? createHash('sha256').update(marks.sort(byCode).join('\n')).digest('hex') : '' }
}

/** Every file in a folder with its text, and a hash of them all, which is empty when there is more than this reads. Nothing outside the folder is read. `skip` has paths inside it. */
export const readFolder = async (root: string, limits: { most: number; bytes: number; skip?: string[] }) => readAll(root, await walk(root, limits), limits)

/** Reads a skill's files. `name` is empty when its SKILL.md has none. */
async function read(root: string, all: Awaited<ReturnType<typeof walk>>): Promise<Contents> {
  const { files, hash } = await readAll(root, all)
  const main = files.find(({ name }) => name === MAIN)?.text ?? ''
  const { data, body } = readFrontmatter(main)
  const firstLine = body.split('\n').map((line) => line.replace(/^#+\s/, '').trim()).find(Boolean)
  return {
    name: plain(data.name, 200),
    description: plain(data.description ?? firstLine, 2000),
    files: files.map(({ name, size, unread }) => ({ name, size, ...(unread && { unread }) })),
    estimatedTokens: Math.round(main.length / 4),
    hash,
  }
}

/**
 * The skill methods of an agent whose skills are folders with a `SKILL.md`. `find` names the folders they are in, those that count most first.
 * With `once`, a skill that several of a place's folders link to is listed for the first of them only.
 */
export function skillsFrom(find: (projectDirs: string[]) => Promise<SkillSource[]>, { once = false } = {}): SkillMethods {
  /** What was read of each real folder. It is read again only when a size or a time in it changes. */
  let known = new Map<string, { print: string; contents: Contents }>()
  let listed = new Map<string, { root: string; files: SkillFile[] }>()

  async function foldersOf({ dir, skip, single }: SkillSource): Promise<string[]> {
    if (single) return [dir]
    const names = await fs.readdir(dir).catch(() => [])
    return names.filter((name) => !name.startsWith('.') && !skip?.includes(name.toLowerCase())).sort(byCode).map((name) => path.join(dir, name))
  }

  return {
    async listSkills(projectDirs) {
      const skills: SkillDef[] = []
      const seen = new Set<string>()
      const nowKnown: typeof known = new Map()
      const nowListed: typeof listed = new Map()
      for (const source of await find(projectDirs)) {
        const { scope, projectDir, pluginName } = source
        const realDir = await fs.realpath(source.dir).catch(() => undefined)
        // An agent's plugin can be there for some projects only.
        const place = scope === 'plugin' ? projectDir ?? '' : ''
        if (!realDir || seen.has(`${place}\0${realDir}`)) continue
        seen.add(`${place}\0${realDir}`)
        for (const folder of await foldersOf(source)) {
          if (!await isFile(path.join(folder, MAIN)) && !await linksAway(folder)) continue
          const root = await fs.realpath(folder).catch(() => undefined)
          if (!root) continue
          const here = `${scope}\0${projectDir ?? ''}\0${root}`
          if (once && seen.has(here)) continue
          seen.add(here)
          const all = await walk(root)
          const print = JSON.stringify(all)
          const before = nowKnown.get(root) ?? known.get(root)
          const contents = before?.print === print ? before.contents : await read(root, all)
          nowKnown.set(root, { print, contents })
          const refId = idOf(`${place}\0${folder}`)
          nowListed.set(refId, { root, files: contents.files })
          const changed = Math.max(...all.found.map((file) => file.changed))
          skills.push({
            refId,
            folderId: idOf(root),
            ...contents,
            name: contents.name || plain(path.basename(folder), 200) || 'skill',
            scope, projectDir, pluginName, folder,
            modifiedAt: new Date(changed).toISOString(),
            removable: scope === 'user' || scope === 'project',
          })
        }
      }
      known = nowKnown
      listed = nowListed
      // Plain data has no fields without a value.
      return JSON.parse(JSON.stringify(skills)) as SkillDef[]
    },

    async readSkillFile(refId, name) {
      const skill = listed.get(refId)
      const file = skill?.files.find((each) => each.name === name)
      if (!skill || !file || file.unread) return null
      try {
        // Asked again, because it may have become a link since.
        const real = await fs.realpath(path.join(skill.root, name))
        const stat = await fs.stat(real)
        if (!isInside(skill.root, real) || !stat.isFile() || stat.size > MAX_BYTES) return null
        return textOf(await fs.readFile(real))
      } catch { return null }
    },
  }
}

/** Whether its SKILL.md is a link that leads nowhere we can read. It is still worth showing. */
const linksAway = async (folder: string) => (await fs.lstat(path.join(folder, MAIN)).catch(() => undefined))?.isSymbolicLink() ?? false

/** A project's folder and those above it, up to its repository. Only the folder itself if it isn't in one, and none if it is gone. */
export async function projectFolders(dir: string): Promise<string[]> {
  if (!path.isAbsolute(dir) || !await isFolder(dir)) return []
  const folders: string[] = []
  for (let folder = path.resolve(dir); ; folder = path.dirname(folder)) {
    folders.push(folder)
    if (await exists(path.join(folder, '.git'))) return folders
    if (folder === path.dirname(folder)) return folders.slice(0, 1)
  }
}

/** Where the skills of an agent's plugin are: in `skills`, and in the folders that `skills` in its manifest names. */
export async function pluginSkills({ root, skills, ...rest }: {
  root: string; pluginName: string; projectDir?: string; skills?: unknown
}): Promise<SkillSource[]> {
  const real = await fs.realpath(root).catch(() => undefined)
  if (!real) return []
  const usual = path.join(root, 'skills')
  const named = (Array.isArray(skills) ? skills : [skills]).filter((each): each is string => typeof each === 'string' && each !== '')
  const sources: SkillSource[] = []
  for (const dir of [usual, ...named.map((each) => path.resolve(root, each))]) {
    const target = await fs.realpath(dir).catch(() => undefined)
    if (!target || !isInside(real, target) || sources.some((source) => source.dir === dir)) continue
    sources.push({ ...rest, scope: 'plugin', dir, ...(dir !== usual && await isFile(path.join(dir, MAIN)) && { single: true }) })
  }
  if (!sources.length && !named.length && await isFile(path.join(root, MAIN))) sources.push({ ...rest, scope: 'plugin', dir: root, single: true })
  return sources
}
