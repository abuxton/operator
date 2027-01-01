import { createHash } from 'node:crypto'
import { lstat } from 'node:fs/promises'
import path from 'node:path'
import { parseSkills, type PluginManifest, type SkillDef } from '../core/contract'
import type { Session } from '../core/merge'
import { projectFolders } from '../core/skill-folders'
import { reviewSkill, type ReviewedFile, type SkillFact } from '../core/skill-review'
import { GLOBAL, type Skill, type SkillAgent, type SkillDetail, type SkillList, type SkillPlace } from '../core/skills'
import type { HostManager } from './plugins/host-manager'
import type { SkillStore } from './skill-store'

/** How many files are asked for at once. */
const AT_ONCE = 8

interface Options {
  manifests: PluginManifest[]
  host: Pick<HostManager, 'status' | 'callAgent' | 'log'>
  sessions: () => Pick<Session, 'cwd'>[]
  store: SkillStore
  home: string
}
type Project = SkillPlace & { dir: string; repo: boolean }
interface Listed { agent: string; def: SkillDef }

const isInside = (root: string, target: string) => {
  const way = path.relative(root, target)
  return way !== '..' && !way.startsWith(`..${path.sep}`) && !path.isAbsolute(way)
}
const idOf = (dir: string) => createHash('sha256').update(dir).digest('hex').slice(0, 16)
const keyOf = ({ agent, def }: Listed) => `${agent}/${def.refId}`

/** Every agent's skills, by the places they work in, and what is worth reading in them. */
export function createSkills({ manifests, host, sessions, store, home }: Options) {
  let listed = new Map<string, Listed>()
  let placeDirs = new Map<string, string>()
  /** Every folder that was asked about, as sessions and the person named them. */
  let askedDirs: string[] = []
  /** What was found in each folder's files, for as long as they are the same. */
  const reviewed = new Map<string, { hash: string; facts: SkillFact[] }>()

  /** The folder that stands for the project, and whether it is a repository. Undefined for the home folder, and for one that is gone. */
  async function projectOf(dir: string): Promise<{ dir: string; repo: boolean } | undefined> {
    if (path.resolve(dir) === path.resolve(home)) return undefined
    const folders = await projectFolders(dir)
    const top = folders.at(-1)
    if (!top) return undefined
    // Some people keep their whole home folder in git. That doesn't make one project of everything in it.
    return top === path.resolve(home) ? { dir: folders[0], repo: false } : { dir: top, repo: await lstat(path.join(top, '.git')).then(() => true, () => false) }
  }

  /** The projects that sessions ran in, the latest first, and those that the person added. */
  async function projects(): Promise<{ found: Map<string, Project>; dirs: string[] }> {
    const ran = new Map<string, number>()
    for (const { cwd } of sessions()) if (cwd) ran.set(cwd, (ran.get(cwd) ?? 0) + 1)
    const added = store.folders()
    const all = [...new Set([...ran.keys(), ...added])]
    const tops = await Promise.all(all.map(projectOf))
    const found = new Map<string, Project>()
    all.forEach((dir, n) => {
      const top = tops[n]
      if (!top) return
      const known = found.get(top.dir) ?? { id: idOf(top.dir), name: path.basename(top.dir) || top.dir, ...top, sessions: 0, added: false }
      found.set(top.dir, { ...known, repo: known.repo || top.repo, sessions: known.sessions + (ran.get(dir) ?? 0), added: known.added || added.includes(dir) })
    })
    return { found, dirs: all.filter((_, n) => tops[n]) }
  }

  async function ask(agentId: string, packageId: string, noSkills: boolean | undefined, dirs: string[]): Promise<{ agent: SkillAgent; defs: SkillDef[] } | undefined> {
    const status = host.status().find(({ kind, id }) => kind === 'agent' && id === agentId)
    if (!status || status.state === 'disabled') return undefined
    const agent = (state: SkillAgent['state'], reason?: string) => ({ agent: { id: agentId, state, ...(reason && { reason }) }, defs: [] })
    if (noSkills) return agent('none')
    if (status.state === 'starting') return agent('starting')
    if (status.state === 'failed') return agent('failed', status.reason)
    if (!status.methods.includes('listSkills')) return agent('unknown')
    try {
      const { skills: defs, problems } = parseSkills(await host.callAgent(agentId, 'listSkills', [dirs]))
      for (const problem of problems) host.log(packageId, 'warn', `A skill was left out. ${problem}`)
      return { agent: { id: agentId, state: 'listed' }, defs }
    } catch (error) {
      return agent('failed', (error as Error).message)
    }
  }

  const textOf = async ({ agent, def }: Listed, { name, unread }: SkillDef['files'][number]): Promise<ReviewedFile> =>
    ({ name, text: unread ? null : await host.callAgent(agent, 'readSkillFile', [def.refId, name]), ...(unread && { unread }) })

  async function filesOf(skill: Listed): Promise<ReviewedFile[]> {
    const files: ReviewedFile[] = []
    for (let n = 0; n < skill.def.files.length; n += AT_ONCE) {
      files.push(...await Promise.all(skill.def.files.slice(n, n + AT_ONCE).map((file) => textOf(skill, file))))
    }
    return files
  }

  /** What is worth reading in its files. Whether another skill has its name isn't among it. */
  async function factsOf(skill: Listed): Promise<SkillFact[]> {
    const { folderId, hash, name } = skill.def
    const before = reviewed.get(folderId)
    if (hash && before?.hash === hash) return before.facts
    const facts = reviewSkill(await filesOf(skill), name, [])
    reviewed.set(folderId, { hash, facts })
    return facts
  }

  /** The names of an agent's other skills that work where this one does. */
  const namesBeside = (skill: Listed): string[] => [...listed.values()].filter(({ agent, def }) =>
    agent === skill.agent && def.folderId !== skill.def.folderId
    && (!def.projectDir || !skill.def.projectDir || def.projectDir === skill.def.projectDir)).map(({ def }) => def.name)
  const sameName = (skill: Listed) => reviewSkill([], skill.def.name, namesBeside(skill))

  const find = (key: string): Listed => {
    const skill = listed.get(key)
    if (!skill) throw new Error('This skill is no longer there')
    return skill
  }

  return {
    async list(): Promise<SkillList> {
      const { found, dirs } = await projects()
      const asked = (await Promise.all(manifests.flatMap(({ id, contributes }) => contributes.flatMap((item) =>
        (item.kind === 'agent' ? [ask(item.id, id, item.noSkills, dirs)] : []))))).filter((each) => each !== undefined)
      const all = asked.flatMap(({ agent, defs }) => defs.map((def): Listed => ({ agent: agent.id, def })))
      listed = new Map(all.map((skill) => [keyOf(skill), skill]))

      const tops = new Map<string, string | undefined>()
      const placesOf = async ({ projectDir }: SkillDef): Promise<string[]> => {
        if (!projectDir || path.resolve(projectDir) === path.resolve(home)) return [GLOBAL]
        if (!tops.has(projectDir)) tops.set(projectDir, (await projectOf(projectDir))?.dir)
        const top = tops.get(projectDir)
        // A folder that only holds repositories doesn't have their skills. One that isn't in a repository has those of the folders above it.
        const places = [...found.values()].filter(({ dir, repo }) => (top ? dir === top : isInside(dir, projectDir)) || (!repo && isInside(projectDir, dir)))
        if (places.length) return places.map(({ id }) => id)
        // The plugin knows a project that no session names.
        const ran = sessions().filter(({ cwd }) => cwd && isInside(projectDir, cwd)).length
        const place: Project = { id: idOf(projectDir), name: path.basename(projectDir), dir: projectDir, repo: true, sessions: ran, added: false }
        found.set(projectDir, place)
        return [place.id]
      }

      const skills: Skill[] = []
      for (const skill of all) {
        const { refId, files, ...def } = skill.def
        const facts = await factsOf(skill).catch(() => null)
        skills.push({ ...def, key: `${skill.agent}/${refId}`, agent: skill.agent, files: files.length, places: await placesOf(skill.def), review: store.stateOf(def), facts: facts && facts.length + sameName(skill).length })
      }
      askedDirs = dirs
      placeDirs = new Map([...found.values()].map(({ id, dir }) => [id, dir]))
      for (const folderId of reviewed.keys()) if (!all.some(({ def }) => def.folderId === folderId)) reviewed.delete(folderId)
      return {
        places: [{ id: GLOBAL, name: 'GLOBAL', sessions: 0, added: false }, ...[...found.values()].map(({ id, name, dir, sessions: ran, added }) => ({ id, name, dir, sessions: ran, added }))],
        agents: asked.map(({ agent }) => agent),
        skills,
      }
    },

    /** The skill that a key stands for, as its plugin listed it last. */
    defOf: (key: string): SkillDef => find(key).def,
    /** The projects as they were listed last. */
    known: (): { dirs: string[]; places: { id: string; dir: string }[] } => ({ dirs: askedDirs, places: [...placeDirs].map(([id, dir]) => ({ id, dir })) }),
    /** The folder of a place. Undefined for `global`. */
    dirOf(placeId: string): string | undefined {
      if (placeId === GLOBAL) return undefined
      const dir = placeDirs.get(placeId)
      if (!dir) throw new Error('This project is no longer there')
      return dir
    },

    /** Its files as they are now, and what is worth reading in them. */
    async detail(key: string): Promise<SkillDetail> {
      const skill = find(key)
      const read = await filesOf(skill)
      const facts = [...reviewSkill(read, skill.def.name, namesBeside(skill))]
      return { hash: skill.def.hash, facts, files: read.map((file, n) => ({ ...file, size: skill.def.files[n].size })) }
    },

    /** `hash` is of what the person saw, so a change since then isn't marked too. */
    markReviewed: (key: string, hash: string): Promise<void> => store.markReviewed({ folderId: find(key).def.folderId, hash }),

    addProject: (dir: string): Promise<void> => {
      if (path.resolve(dir) === path.resolve(home)) throw new Error('The skills in your home folder are the global ones')
      return store.addFolder(dir)
    },
    async removeProject(id: string): Promise<void> {
      for (const dir of store.folders()) if (idOf((await projectOf(dir))?.dir ?? dir) === id) await store.removeFolder(dir)
    },
  }
}
