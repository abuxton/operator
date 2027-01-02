import { randomUUID } from 'node:crypto'
import { lstat, readFile, realpath, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { Changed, Taken } from '../../core/installing'
import { skillsFrom } from '../../core/skill-folders'
import { isSkillName, type SkillSource } from '../../core/skills-cli'
import type { StagedSkill } from '../../core/staging'
import { backUp, type Backup } from './backup'
import type { SkillsCli, ToolAgent } from './cli'
import { lockFile, readLock, type LockEntry } from './locks'

/** Where a change is made: in a project's folder, or for everything when it has none. */
export interface Target { projectDir?: string }

interface Options {
  cli: Pick<SkillsCli, 'run' | 'agents'>
  /** A folder of Operator's own for copies. */
  folder: string
  home: string
  env?: NodeJS.ProcessEnv
  /** Puts a folder in the system's bin. */
  trash(folder: string): Promise<void>
}

const DIFFERS = "What was installed isn't what you reviewed: its source changed in between. Everything is as it was. Fetch it again to see what is new."
const TOO_LARGE = "It is too large for Operator to compare, so it can't tell whether you get what you reviewed."

const isThere = (target: string) => lstat(target).then(() => true, () => false)

/** The hash of a skill's folder as it is now. Empty when there is none, or when it can't be compared. */
async function hashOf(folder: string): Promise<string> {
  const [found] = await skillsFrom(async () => [{ dir: folder, scope: 'user', single: true }]).listSkills([])
  return found?.hash ?? ''
}

/** What a lock file calls the place that a skill came from. */
const isSource = (entry: LockEntry, { kind, source }: SkillSource, cwd: string) => {
  // A project's file names a folder from where the project is.
  if (kind === 'folder') return entry.sourceType === 'local' && path.resolve(cwd, entry.source) === path.resolve(source)
  const plain = (text: string | undefined) => text?.replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/tree\/.*$/, '').toLowerCase()
  return [entry.source, entry.sourceUrl].some((each) => plain(each) === plain(source))
}

/** Installs, updates and removes skills with the tool. Whatever doesn't end as it should is put back. */
export function createChanger({ cli, folder, home, env = process.env, trash }: Options) {
  let last: Promise<unknown> = Promise.resolve()
  /** One at a time, because they share lock files. */
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const mine = last.then(work, work)
    last = mine.catch(() => undefined)
    return mine
  }

  const where = ({ projectDir }: Target) => ({ cwd: projectDir ?? home, everywhere: !projectDir, lock: lockFile(projectDir, home, env) })

  /** The folders that the tool puts skills in for these agents. */
  async function foldersFor(agents: string[], { projectDir }: Target): Promise<string[]> {
    const known = await cli.agents()
    const shared = path.join(projectDir ?? home, '.agents/skills')
    const dirs = new Set(agents.map((id) => {
      const agent = known.find((each) => each.id === id)
      if (!agent || (!projectDir && !agent.globalSkillsDir)) throw new Error(`The skills tool can't install for ${id} here`)
      if (agent.universal) return shared
      return projectDir ? path.join(projectDir, agent.projectSkillsDir) : agent.globalSkillsDir!
    }))
    // With more than one, the files are in the shared folder and the others get a link to it.
    return dirs.size > 1 ? [...new Set([shared, ...dirs])] : [...dirs]
  }

  /** Runs a change with copies of everything it can touch. Anything thrown puts them all back. */
  async function guarded<T>(targets: string[], work: (backup: Backup) => Promise<T>): Promise<T> {
    const backup = await backUp(targets, path.join(folder, randomUUID()))
    let result
    try {
      result = await work(backup)
    } catch (error) {
      await backup.restore()
      await backup.drop()
      throw error
    }
    await backup.drop()
    return result
  }

  /** Makes a lock file say about one skill what it said before. */
  async function unlock(file: string, id: string, before: LockEntry | undefined, text: string | null) {
    const entry = (await readLock(file)).get(id)
    if (!entry) return
    const now = JSON.parse(await readFile(file, 'utf8'))
    delete now.skills[entry.name]
    if (before && text !== null) now.skills[before.name] = JSON.parse(text).skills[before.name]
    await writeFile(file, `${JSON.stringify(now, null, 2)}\n`)
  }

  /** Looks at each skill after the tool ran. Those that aren't what was reviewed are undone by themselves, and the rest stays. */
  async function settle(skills: Pick<StagedSkill, 'id' | 'hash'>[], failures: Map<string, string>, folders: (id: string) => string[], lock: string, before: Map<string, LockEntry>, text: string | null, backup: Backup): Promise<Changed[]> {
    const changed: Changed[] = []
    for (const { id, hash } of skills) {
      const failure = failures.get(id)
      const right = !failure && (await Promise.all(folders(id).map(hashOf))).every((each) => each === hash)
      if (right) {
        changed.push({ id, state: 'done' })
        continue
      }
      for (const each of folders(id)) await backup.restore(each)
      await unlock(lock, id, before.get(id), text)
      changed.push(failure ? { id, state: 'failed', why: failure } : { id, state: 'undone', why: DIFFERS })
    }
    // Then even the lock file is as it was, to the last space.
    if (changed.every(({ state }) => state !== 'done')) await backup.restore()
    return changed
  }

  /** Which of these can't be installed there, because something has the name. `same` is the very same skill, which another agent can get too. */
  async function taken(skills: Pick<StagedSkill, 'id' | 'hash'>[], source: SkillSource, agents: string[], target: Target): Promise<Record<string, Taken>> {
    const [folders, lock] = await Promise.all([foldersFor(agents, target), readLock(where(target).lock)])
    const found: Record<string, Taken> = {}
    for (const { id, hash } of skills) {
      const entry = lock.get(id)
      const there = (await Promise.all(folders.map(async (each) => ((await isThere(path.join(each, id))) ? [await hashOf(path.join(each, id))] : [])))).flat()
      if (entry && !isSource(entry, source, where(target).cwd)) found[id] = 'tracked'
      else if (there.length) found[id] = !entry ? 'other' : hash && there.every((each) => each === hash) ? 'same' : 'older'
    }
    return found
  }

  const readText = (file: string) => readFile(file, 'utf8').catch(() => null)

  return {
    foldersFor,
    taken,

    /** Every folder at a place with the name of this skill, for any agent that the tool knows: those with the very same skill, and those with another one. */
    async existing(folder: string, agents: ToolAgent[], { projectDir }: Target): Promise<{ same: string[]; others: string[] }> {
      const id = path.basename(folder)
      const dirs = agents.flatMap((agent) => (projectDir ? [path.join(projectDir, agent.projectSkillsDir)] : agent.globalSkillsDir ? [agent.globalSkillsDir] : []))
      const all = [...new Set([path.join(projectDir ?? home, '.agents/skills'), ...dirs])].map((each) => path.join(each, id))
      const real = (target: string) => realpath(target).catch(() => '')
      const [realFolder, hash] = await Promise.all([real(folder), hashOf(folder)])
      const isSame = async (each: string) => path.resolve(each) === path.resolve(folder) || (realFolder !== '' && await real(each) === realFolder) || (hash !== '' && await hashOf(each) === hash)
      const found = (await Promise.all(all.map(async (each) => ((await isThere(each)) ? [{ each, same: await isSame(each) }] : [])))).flat()
      return { same: [...new Set([folder, ...found.flatMap(({ each, same }) => (same ? [each] : []))])], others: found.flatMap(({ each, same }) => (same ? [] : [each])) }
    },

    install: (skills: Pick<StagedSkill, 'id' | 'hash'>[], source: SkillSource, agents: string[], target: Target, signal?: AbortSignal): Promise<Changed[]> => inTurn(async () => {
      const { cwd, everywhere, lock } = where(target)
      if (skills.some(({ hash }) => !hash)) throw new Error(TOO_LARGE)
      const names = await taken(skills, source, agents, target)
      const refused = skills.find(({ id }) => names[id] && names[id] !== 'same')
      if (refused) throw new Error(`A skill called ${refused.id} is already there.`)
      const folders = await foldersFor(agents, target)
      const of = (id: string) => folders.map((each) => path.join(each, id))
      return guarded([...skills.flatMap(({ id }) => of(id)), lock], async (backup) => {
        const [before, text] = await Promise.all([readLock(lock), readText(lock)])
        const { results } = await cli.run({ do: 'add', source: source.source, skills: skills.map(({ id }) => id), agents, everywhere }, { cwd, signal })
        const failures = new Map(skills.flatMap(({ id }) => {
          const result = results.find((each) => each.name === id || (each.path && path.basename(each.path) === id))
          return result?.status === 'installed' ? [] : [[id, result?.reason ?? result?.error ?? "The tool didn't install it"] as const]
        }))
        return settle(skills, failures, of, lock, before, text, backup)
      })
    }),

    /** Updates one skill to what was fetched and reviewed. `places` are the folders it is in now. */
    update: (skill: Pick<StagedSkill, 'id' | 'hash'>, places: string[], target: Target, signal?: AbortSignal): Promise<Changed> => inTurn(async () => {
      const { cwd, everywhere, lock } = where(target)
      if (!skill.hash) throw new Error(TOO_LARGE)
      return guarded([...places, lock], async (backup) => {
        const [before, text] = await Promise.all([readLock(lock), readText(lock)])
        const { results: [result] } = await cli.run({ do: 'update', skills: [skill.id], everywhere }, { cwd, signal })
        const failures = new Map(result && ['updated', 'up_to_date'].includes(result.status) ? [] : [[skill.id, result?.error ?? result?.reason ?? "The tool didn't update it"] as const])
        return (await settle([skill], failures, () => places, lock, before, text, backup))[0]
      })
    }),

    check: async (skills: string[], target: Target, signal?: AbortSignal) => {
      const { cwd, everywhere } = where(target)
      return (await cli.run({ do: 'check', skills, everywhere }, { cwd, signal })).results
    },

    /**
     * Removes a skill from all the folders it is in. One that the tool doesn't know goes to the bin, and of a link only the link goes.
     * The tool deletes every skill of that name. So when another one has the name too (`shared`), it isn't asked, and this one goes to the bin.
     */
    remove: (id: string, places: string[], target: Target, shared = false): Promise<void> => inTurn(async () => {
      const { cwd, everywhere, lock } = where(target)
      const listed = isSkillName(id) && (await readLock(lock)).has(id)
      if (listed && !shared) {
        await guarded([...places, lock], async () => {
          const { results: [result] } = await cli.run({ do: 'remove', skills: [id], everywhere }, { cwd })
          if (result?.status !== 'removed') throw new Error(result?.error ?? result?.reason ?? "The tool didn't remove it")
          for (const place of places) if (await isThere(place)) throw new Error(`The tool left ${place}. Everything is as it was.`)
        })
        return
      }
      // Links first: they would lead nowhere without the folder.
      const links = await Promise.all(places.map(async (place) => (await lstat(place)).isSymbolicLink()))
      for (const [n, place] of places.entries()) if (links[n]) await unlink(place)
      for (const [n, place] of places.entries()) if (!links[n]) await trash(place)
      if (listed) await unlock(lock, id, undefined, null)
    }),
  }
}
export type Changer = ReturnType<typeof createChanger>
