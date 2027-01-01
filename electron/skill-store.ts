import path from 'node:path'
import { z } from 'zod'
import type { SkillDef } from '../core/contract'
import type { ReviewState } from '../core/skills'
import { openJsonStore } from './json-store'

const review = z.object({ hash: z.string().min(1), reviewedAt: z.iso.datetime() })
const folder = z.string().refine((value) => path.isAbsolute(value))
/** Keeps each entry that is right, so a slip in one doesn't lose the others. */
const saved = z.object({
  reviewed: z.record(z.string(), z.unknown()).catch({}).transform((all) =>
    Object.fromEntries(Object.entries(all).flatMap(([id, value]) => { const { data } = review.safeParse(value); return data ? [[id, data]] : [] }))),
  folders: z.array(z.unknown()).catch([]).transform((all) => all.flatMap((value) => folder.safeParse(value).data ?? [])),
}).catch({ reviewed: {}, folders: [] })

type Reviewable = Pick<SkillDef, 'folderId' | 'hash'>

export interface SkillStore {
  stateOf(skill: Reviewable): ReviewState
  /** Remembers the skill as it is in `skill`. One that is too large to read whole can't be reviewed. */
  markReviewed(skill: Reviewable): Promise<void>
  /** Project folders that the person added themselves. */
  folders(): string[]
  addFolder(dir: string): Promise<void>
  removeFolder(dir: string): Promise<void>
}

/** What the person reviewed, and the project folders they added, in one file. */
export async function openSkillStore(file: string): Promise<SkillStore> {
  const store = await openJsonStore(file, (raw) => saved.parse(raw))
  return {
    stateOf({ folderId, hash }) {
      const { reviewed } = store.get()
      // The same files were reviewed, here or somewhere else, such as before they were installed.
      if (hash && Object.values(reviewed).some((each) => each.hash === hash)) return 'reviewed'
      return Object.hasOwn(reviewed, folderId) ? 'changed' : 'never'
    },
    async markReviewed({ folderId, hash }) {
      if (!hash) throw new Error('This skill is too large to review here')
      await store.update((now) => ({ ...now, reviewed: { ...now.reviewed, [folderId]: { hash, reviewedAt: new Date().toISOString() } } }))
    },
    folders: () => store.get().folders,
    async addFolder(dir) { await store.update((now) => ({ ...now, folders: [...new Set([...now.folders, path.resolve(dir)])] })) },
    async removeFolder(dir) { await store.update((now) => ({ ...now, folders: now.folders.filter((each) => each !== dir) })) },
  }
}
