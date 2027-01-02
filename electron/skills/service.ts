import path from 'node:path'
import type { PluginManifest, SkillDef } from '../../core/contract'
import type { Changed, InstallPlan, Origin, UpdateCheck } from '../../core/installing'
import type { SkillDetail } from '../../core/skills'
import { isSkillName, parseSource, skillsCommand, type SkillSource } from '../../core/skills-cli'
import { sourceLinks, type Staged } from '../../core/staging'
import type { createSkills } from '../skills'
import type { Changer, Target } from './change'
import type { SkillsCli } from './cli'
import { lockFile, readLock, type LockEntry } from './locks'
import type { Stager } from './stage'

interface Options {
  manifests: PluginManifest[]
  skills: Pick<ReturnType<typeof createSkills>, 'defOf' | 'dirOf' | 'list'>
  cli: Pick<SkillsCli, 'agents'>
  stager: Stager
  changer: Changer
  home: string
  env?: NodeJS.ProcessEnv
}

/** The source to fetch a skill from again. Null for the kinds that Operator doesn't fetch. */
function sourceOf(entry: LockEntry, cwd: string, home: string): SkillSource | null {
  if (entry.sourceType === 'local') return { kind: 'folder', source: path.resolve(cwd, entry.source) }
  if (!['github', 'gitlab', 'git'].includes(entry.sourceType)) return null
  const repository = entry.sourceType === 'github' ? entry.source : entry.sourceUrl ?? entry.source
  const found = parseSource(repository, home)
  if ('problem' in found) return null
  // From a branch of its own, it has to be looked for there again.
  return entry.ref && found.kind === 'github' && !found.source.startsWith('https:') ? { kind: 'github', source: `https://github.com/${found.source}/tree/${encodeURIComponent(entry.ref)}` } : found
}

/** What the window asks for around installing. It names skills, agents and places by what Operator calls them, never by a path. */
export function createInstaller({ manifests, skills, cli, stager, changer, home, env = process.env }: Options) {
  const agents = new Map(manifests.flatMap(({ contributes }) => contributes.flatMap((item) => (item.kind === 'agent' && item.skillsId ? [[item.id, item.skillsId] as const] : []))))
  const toolIds = (ids: string[]) => [...new Set(ids.map((id) => {
    const found = agents.get(id)
    if (!found) throw new Error(`Operator can't install skills for ${id}`)
    return found
  }))]
  const targetOf = (placeId: string): Target => ({ projectDir: skills.dirOf(placeId) })
  const targetOfDef = ({ scope, projectDir }: SkillDef): Target => (scope === 'project' && projectDir && path.resolve(projectDir) !== path.resolve(home) ? { projectDir } : {})

  const chosen = (stagedId: string, ids: string[]) => ids.map((id) => {
    const skill = stager.get(stagedId).skills.find((each) => each.id === id)
    if (!skill) throw new Error('This skill is no longer there')
    return skill
  })

  /** Every folder that a skill is in at its place, and those with another skill of its name, for agents that Operator doesn't know too. */
  async function foldersOf(def: SkillDef) {
    // Only the tool's own skills need the tool. Without it, any other can still go to the bin.
    const known = await cli.agents().catch(async (error) => {
      if (await entryOf(def)) throw error
      return []
    })
    return changer.existing(def.folder, known, targetOfDef(def))
  }

  async function entryOf(def: SkillDef): Promise<LockEntry | undefined> {
    if (def.scope !== 'user' && def.scope !== 'project') return undefined
    return (await readLock(lockFile(targetOfDef(def).projectDir, home, env))).get(path.basename(def.folder))
  }

  async function originOf(def: SkillDef): Promise<Origin> {
    const entry = await entryOf(def)
    const cwd = targetOfDef(def).projectDir ?? home
    const source = entry ? sourceOf(entry, cwd, home) : null
    // Without the tool's agents, only Operator's own view is left. Removing and updating ask again, and then it is an error.
    const { same, others } = def.removable ? await foldersOf(def).catch(() => ({ same: [def.folder], others: [] })) : { same: [def.folder], others: [] }
    return {
      id: path.basename(def.folder), source, links: source ? sourceLinks(source, entry?.commit, entry?.skillPath) : null,
      // The list has only the name, so with two it can't be told which one the tool put there.
      canUpdate: source !== null && source.kind !== 'folder' && !others.length,
      folders: same, others,
      ...(entry && { from: entry.source, commit: entry.commit, updatedAt: entry.updatedAt }),
    }
  }

  return {
    /** The agents that skills can be installed for. */
    agents: (): string[] => [...agents.keys()],

    /** Fetches what the person named. */
    async open(typed: string, id: string): Promise<Staged> {
      const source = parseSource(typed, home)
      if ('problem' in source) throw new Error(source.problem)
      return stager.stage(source, id)
    },
    detail: (stagedId: string, skillId: string): Promise<SkillDetail> => stager.detail(stagedId, skillId),
    markReviewed: (stagedId: string, skillId: string): Promise<void> => stager.markReviewed(stagedId, skillId),
    close: (stagedId: string): Promise<void> => stager.close(stagedId),

    async plan(stagedId: string, agentIds: string[], placeId: string): Promise<InstallPlan> {
      const target = targetOf(placeId)
      const { source, skills: staged } = stager.get(stagedId)
      const tools = toolIds(agentIds)
      const list = lockFile(target.projectDir, home, env)
      if (!tools.length) return { taken: {}, folders: [], list, also: [] }
      const folders = await changer.foldersFor(tools, target)
      const others = [...agents].filter(([id]) => !agentIds.includes(id))
      const shares = await Promise.all(others.map(async ([id, tool]) => ((await changer.foldersFor([tool], target).catch(() => [])).some((each) => folders.includes(each)) ? [id] : [])))
      return { taken: await changer.taken(staged, source, tools, target), folders, list, also: shares.flat() }
    },

    /** The same command, for a terminal. */
    command(stagedId: string, skillIds: string[], agentIds: string[], placeId: string): string {
      return skillsCommand({ do: 'add', source: stager.get(stagedId).source.source, skills: skillIds, agents: toolIds(agentIds), everywhere: !targetOf(placeId).projectDir }).shown
    },

    install: (stagedId: string, skillIds: string[], agentIds: string[], placeId: string): Promise<Changed[]> =>
      changer.install(chosen(stagedId, skillIds), stager.get(stagedId).source, toolIds(agentIds), targetOf(placeId)),

    origin: (key: string): Promise<Origin> => originOf(skills.defOf(key)),

    async check(key: string): Promise<UpdateCheck> {
      const def = skills.defOf(key)
      const id = path.basename(def.folder)
      if (!isSkillName(id)) return { state: 'unknown', changedHere: false, why: "Its folder's name isn't one that the tool takes" }
      const [found] = await changer.check([id], targetOfDef(def))
      if (!found) return { state: 'unknown', changedHere: false, why: 'The tool said nothing about it' }
      const state = ({ up_to_date: 'current', modified: 'current', outdated: 'available', missing: 'missing', skipped: 'unknown', failed: 'unknown' } as const)[found.status]
      return { state, changedHere: found.modified === true || found.status === 'modified', ...((found.reason ?? found.error) && { why: found.reason ?? found.error }) }
    },

    /** Updates an installed skill to the one of its name in a collection that was fetched from its source. */
    async update(key: string, stagedId: string): Promise<Changed> {
      const def = skills.defOf(key)
      const { same, others } = await foldersOf(def)
      if (others.length) throw new Error(`Another skill has this name: ${others.join(', ')}. The tool could change that one instead.`)
      const [skill] = chosen(stagedId, [path.basename(def.folder)])
      return changer.update(skill, same, targetOfDef(def))
    },

    async remove(key: string): Promise<void> {
      const def = skills.defOf(key)
      if (!def.removable) throw new Error("Operator can't remove this skill. Remove what brought it.")
      const { same, others } = await foldersOf(def)
      await changer.remove(path.basename(def.folder), same, targetOfDef(def), others.length > 0)
    },
  }
}
export type Installer = ReturnType<typeof createInstaller>
