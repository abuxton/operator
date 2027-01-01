import type { SkillFact } from './skill-review'
import type { SkillSource } from './skills-cli'
import type { SourceLinks, StagedSkill } from './staging'

/** Why a skill can't be ticked: it is installed there from the same source, or something else has its name. `same` can still be given to another agent. */
export type Taken = 'same' | 'older' | 'other' | 'tracked'

/** What installing in a place for some agents would do. */
export interface InstallPlan {
  /** By skill. Those that can be installed aren't in it. */
  taken: Record<string, Taken>
  /** The folders that the skills go into, and the list they are written in. */
  folders: string[]
  list: string
  /** Other agents of Operator's that read one of those folders, and so get the skills too. */
  also: string[]
}

/** What happened to one skill. `undone` means that it is as it was before. */
export interface Changed { id: string; state: 'done' | 'undone' | 'failed'; why?: string }

/** Where an installed skill came from, as the skills tool wrote it down. */
export interface Origin {
  /** What to open its collection with. Null when Operator can't fetch it. */
  source: SkillSource | null
  /** The source in the tool's own words. Undefined when it isn't in a list: then somebody put it there by hand. */
  from?: string
  commit?: string
  updatedAt?: string
  links: SourceLinks | null
  /** The tool can look for an update. */
  canUpdate: boolean
  /** The folder's name, which is its name in a collection. */
  id: string
  /** Every folder it is in. They go when it is removed. */
  folders: string[]
  /** Folders with another skill of the same name. They stay. */
  others: string[]
}

export type UpdateState = 'current' | 'available' | 'missing' | 'unknown'
export interface UpdateCheck { state: UpdateState; changedHere: boolean; why?: string }

/** What a skill can do that has to be read before it is installed. */
const TO_READ: ReadonlySet<SkillFact['kind']> = new Set(['runs-on-load', 'hooks', 'allowed-tools', 'script'])

/** Why the person has to say that they read it: others flagged it, nobody checked it, or it can run something. */
export const mustBeRead = ({ ratings, facts }: Pick<StagedSkill, 'ratings' | 'facts'>): boolean =>
  ratings.flagged || ratings.state !== 'rated' || facts.some(({ kind }) => TO_READ.has(kind))
