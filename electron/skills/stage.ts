import { randomUUID } from 'node:crypto'
import { mkdir, rm } from 'node:fs/promises'
import path from 'node:path'
import type { SkillDef } from '../../core/contract'
import { skillsFrom } from '../../core/skill-folders'
import { reviewSkill, type ReviewedFile } from '../../core/skill-review'
import type { SkillDetail } from '../../core/skills'
import { isSkillName, type SkillSource } from '../../core/skills-cli'
import { leftOut, ratingsOf, sourceLinks, STAGE_LIMIT_MS, type Staged, type StagedSkill } from '../../core/staging'
import type { SkillStore } from '../skill-store'
import { ToolError } from '../tools/run'
import type { SkillsCli } from './cli'
import { lockFile, readLock } from './locks'

interface Options {
  cli: Pick<SkillsCli, 'run'>
  /** A folder of Operator's own, for nothing else. */
  folder: string
  store: Pick<SkillStore, 'stateOf' | 'markReviewed'>
  env?: NodeJS.ProcessEnv
}
interface Kept { staged: Staged; defs: Map<string, SkillDef>; read(def: SkillDef, name: string): Promise<string | null> }

/** What a skill is known by before it is installed anywhere. */
const asReviewable = ({ hash }: Pick<SkillDef, 'hash'>) => ({ folderId: `staged:${hash}`, hash })

/** Fetches collections into a folder where no agent looks, so that they can be read before anything is installed. */
export function createStager({ cli, folder, store, env = process.env }: Options) {
  const kept = new Map<string, Kept>()
  const running = new Map<string, AbortController>()
  const dirOf = (id: string) => path.join(folder, id)

  const find = (id: string): Kept => {
    const found = kept.get(id)
    if (!found) throw new Error('This collection is no longer open')
    return found
  }
  const defOf = (id: string, skillId: string) => {
    const def = find(id).defs.get(skillId)
    if (!def) throw new Error('This skill is no longer there')
    return def
  }
  const filesOf = ({ read }: Kept, def: SkillDef): Promise<ReviewedFile[]> => Promise.all(def.files.map(async ({ name, unread }) =>
    ({ name, text: unread ? null : await read(def, name), ...(unread && { unread }) })))

  async function fetch(id: string, source: SkillSource, signal: AbortSignal): Promise<Staged> {
    const dir = dirOf(id)
    await mkdir(dir, { recursive: true })
    const { results, said } = await cli.run({ do: 'stage', source: source.source }, { cwd: dir, signal, timeoutMs: STAGE_LIMIT_MS })
    const { listSkills, readSkillFile } = skillsFrom(async () => [{ dir: path.join(dir, '.agents/skills'), scope: 'project', projectDir: dir }])
    const [defs, lock] = await Promise.all([listSkills([]), readLock(lockFile(dir, '', {}))])
    const keep: Kept = { staged: { id, source, skills: [], leftOut: leftOut(said, source) }, defs: new Map(), read: (def, name) => readSkillFile(def.refId, name) }
    for (const def of defs) {
      const skillId = path.basename(def.folder)
      if (!isSkillName(skillId)) {
        keep.staged.leftOut.push({ file: skillId, why: 'name' })
        continue
      }
      const security = results.find((each) => each.path && path.basename(each.path) === skillId)?.security
      const { commit, skillPath } = lock.get(skillId) ?? {}
      const skill: StagedSkill = {
        id: skillId, name: def.name, description: def.description, files: def.files.length, estimatedTokens: def.estimatedTokens, hash: def.hash,
        facts: reviewSkill(await filesOf(keep, def), def.name, []),
        ratings: ratingsOf({ security, source, said, env }),
        reviewed: store.stateOf(asReviewable(def)) === 'reviewed',
        links: sourceLinks(source, commit, skillPath),
      }
      keep.defs.set(skillId, def)
      keep.staged.skills.push(skill)
    }
    if (!keep.staged.skills.length) throw new Error(`There is no skill in ${source.source} that can be installed`)
    signal.throwIfAborted()
    kept.set(id, keep)
    return keep.staged
  }

  return {
    /** Takes away what an earlier run left. */
    clear: () => rm(folder, { recursive: true, force: true }),

    /** `id` names it from the start, so that it can be closed before it is here. */
    async stage(source: SkillSource, id: string = randomUUID()): Promise<Staged> {
      const stop = new AbortController()
      running.set(id, stop)
      try {
        return await fetch(id, source, stop.signal)
      } catch (error) {
        await rm(dirOf(id), { recursive: true, force: true })
        if (error instanceof ToolError && error.kind === 'time') {
          throw new Error(`${source.source} didn’t arrive within ${STAGE_LIMIT_MS / 60_000} minutes, so Operator stopped. Nothing was installed. The connection may be slow, or Git was waiting for an answer in another window.`, { cause: error })
        }
        throw error
      } finally {
        running.delete(id)
      }
    },

    get: (id: string): Staged => find(id).staged,

    /** One skill's files, as they were fetched. */
    async detail(id: string, skillId: string): Promise<SkillDetail> {
      const def = defOf(id, skillId)
      const files = await filesOf(find(id), def)
      return { hash: def.hash, facts: find(id).staged.skills.find((each) => each.id === skillId)!.facts, files: files.map((file, n) => ({ ...file, size: def.files[n].size })) }
    },

    async markReviewed(id: string, skillId: string): Promise<void> {
      await store.markReviewed(asReviewable(defOf(id, skillId)))
      find(id).staged.skills.find((each) => each.id === skillId)!.reviewed = true
    },

    /** Stops fetching it, or takes it away. */
    async close(id: string): Promise<void> {
      running.get(id)?.abort()
      if (kept.delete(id)) await rm(dirOf(id), { recursive: true, force: true })
    },
  }
}
export type Stager = ReturnType<typeof createStager>
