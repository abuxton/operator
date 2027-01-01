import type { SkillDef } from './contract'
import type { ReviewedFile, SkillFact } from './skill-review'

/** Whether the person has reviewed a skill as it is now. */
export type ReviewState = 'never' | 'reviewed' | 'changed'

/** Where skills can work: everywhere, which has the id `global`, or in one project. */
export interface SkillPlace {
  id: string
  name: string
  /** The project's folder. Not for `global`. */
  dir?: string
  /** How many sessions ran in it. */
  sessions: number
  /** The person added it themselves. */
  added: boolean
}
export const GLOBAL = 'global'

/** A skill as one agent finds it. */
export interface Skill extends Omit<SkillDef, 'refId' | 'files'> {
  /** Its agent and what the plugin calls it. */
  key: string
  agent: string
  /** The places it works in by itself: `global`, or ids of projects. */
  places: string[]
  files: number
  review: ReviewState
  /** The package that brought it and was reviewed as a whole, which counts for this too. */
  reviewedWith?: string
  /** How many things are worth reading. Null when its files couldn't be read, which isn't the same as none. */
  facts: number | null
}

/** What is known about an agent's skills. `unknown` is a plugin that doesn't say. */
export interface SkillAgent { id: string; state: 'listed' | 'none' | 'unknown' | 'starting' | 'failed'; reason?: string }

export interface SkillList { places: SkillPlace[]; agents: SkillAgent[]; skills: Skill[] }

/** One skill, opened. A file's text is null when `unread` says why, or when it has gone. */
export interface SkillDetail { hash: string; facts: SkillFact[]; files: (ReviewedFile & { size: number })[] }

/** Skills that share a real folder count once. */
export const countSkills = (skills: Pick<Skill, 'folderId'>[]): number => new Set(skills.map(({ folderId }) => folderId)).size

/** An empty string means any. */
export interface SkillFilter { text: string; agent: string; scope: Skill['scope'] | ''; review: ReviewState | '' }
export const NO_SKILL_FILTER: SkillFilter = { text: '', agent: '', scope: '', review: '' }

/** Every word of the text must be in the name or the description. */
export function filterSkills(skills: Skill[], { text, agent, scope, review }: SkillFilter): Skill[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  return skills.filter((skill) => (!agent || skill.agent === agent) && (!scope || skill.scope === scope) && (!review || skill.review === review)
    && words.every((word) => `${skill.name}\n${skill.description}`.toLowerCase().includes(word)))
}

/** Whether a session's record of a skill means this one. Agents write a plugin's as `plugin:skill`. */
export const isCalled = ({ name, pluginName }: Pick<Skill, 'name' | 'pluginName'>, label: string): boolean =>
  label === name || (pluginName !== undefined && label === `${pluginName}:${name}`)
