import { z } from 'zod'
import { isSkillName, parseSource } from './skills-cli'

const MAX_WORDS = 200
const MAX_FOUND = 25

/** A skill that the public list at skills.sh knows. It has no description there. */
export interface FoundSkill {
  /** Its folder's name, which is its name in the collection. */
  id: string
  name: string
  /** The repository, as owner/repo. */
  source: string
  /** How often it was installed, as skills.sh counts it. */
  installs: number
  page: string
}

const FILLER = /^(?:(?:an?|some|the)\s+)?(?:skills?|something)(?=\s|$)(?:\s+(?:to|for|that|which|can|with|about)(?=\s|$))?/i

/** What to search for, from what the person typed after "Operator, I need…". */
export const searchWords = (typed: string): string =>
  typed.trim().replace(/^[.…,\s]+/, '').replace(FILLER, '').replace(/[.!?…\s]+$/, '').trim().slice(0, MAX_WORDS)

const answer = z.object({ skills: z.array(z.unknown()) })
const skill = z.object({ id: z.string().max(300), name: z.string().max(300), source: z.string().max(200), installs: z.number().nonnegative() })

/** What skills.sh answered. Anything that the skills tool could take for something else is left out. */
export function readFound(given: unknown): FoundSkill[] {
  const whole = answer.safeParse(given)
  if (!whole.success) throw new Error("skills.sh gave an answer that Operator doesn't know")
  return whole.data.skills.flatMap((each) => {
    const { data } = skill.safeParse(each)
    const id = data?.id.split('/').at(-1) ?? ''
    const source = data && parseSource(data.source, '')
    if (!data || !source || 'problem' in source || source.kind !== 'github' || source.source !== data.source || !isSkillName(id)) return []
    return [{ id, name: data.name.replace(/[\p{Cc}\p{Cf}]/gu, '').trim() || id, source: source.source, installs: data.installs, page: `https://skills.sh/${source.source}/${id}` }]
  }).slice(0, MAX_FOUND)
}
