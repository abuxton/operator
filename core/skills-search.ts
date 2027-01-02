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

const LEAD = /^(?:i\s+(?:need|want)(?=\s|$)\s*)?(?:(?:to\s+)?be\s+able\s+to\s+|teach\s+me\s+(?:(?:how\s+to|to|about)\s+)?)?/i
const FILLER = /^(?:(?:an?|some|the)\s+)?(?:skills?|something)(?=\s|$)(?:\s+(?:to|for|that|which|can|with|about)(?=\s|$))?/i

/** What to search for, from what the person typed after "Operator, I need…". */
export const searchWords = (typed: string): string =>
  typed.trim().replace(/^[.…,\s]+/, '').replace(LEAD, '').replace(FILLER, '').trimStart().replace(LEAD, '').replace(/[.!?…\s]+$/, '').trim().slice(0, MAX_WORDS)

// Words that are in any sentence, and verbs that fit any skill. Alone they would find the most popular skills, whatever they do.
const COMMON = new Set(('a able about add all also am an and any are as at be been build by can check collection could create do does each every find fix for from get gives go has have help helps how i if in into is it its just like make makes '
  + 'me my need new no not of on one or our out over please repo repository set should show skill skills so some something than that the their them then there these they this those to up use uses using want way we what when where which will with without would write writes you your').split(' '))
const MAX_QUESTIONS = 5
// More words than this are a sentence about what a skill should do, not someone's name and a skill's.
const MAX_WITH_OWNER = 3
const GITHUB_NAME = /^[a-z\d](?:-?[a-z\d]){0,38}$/i

/** The words that say something, each once. */
function usefulIn(words: string): string[] {
  const seen = new Set<string>()
  return words.split(/[\s,;:!?"“”()]+/).map((word) => word.replace(/^@|\.+$|['’]s$/g, ''))
    .filter((word) => word.length > 1 && !COMMON.has(word.toLowerCase()) && !seen.has(word.toLowerCase()) && seen.add(word.toLowerCase()))
}

/** What to ask for these words: all of them, and then each useful one alone, because the list finds less the more words it gets. */
export function questionsFor(words: string): string[] {
  return [words, ...usefulIn(words).filter((word) => word.toLowerCase() !== words.toLowerCase())].slice(0, MAX_QUESTIONS)
}

/** One question about the skills of someone on GitHub. Without other words, `words` is their name again, because the list wants some. */
export interface OwnerQuestion { owner: string; words: string }

/** Each of a few words could be someone's name on GitHub, and the others the skill of theirs. Nothing says which, so all are asked. */
export function ownersFor(words: string): OwnerQuestion[] {
  const useful = usefulIn(words)
  if (useful.length > MAX_WITH_OWNER) return []
  return useful.filter((word) => GITHUB_NAME.test(word)).map((owner) => ({ owner, words: useful.filter((word) => word !== owner).join(' ') || owner }))
}

const isFrom = ({ source }: FoundSkill, owner: string) => source.split('/')[0].toLowerCase() === owner.toLowerCase()

/** Of an answer about someone's skills, those that are theirs and are named after one of the other words. All of theirs, if there were none. */
export const fromOwner = (found: FoundSkill[], { owner, words }: OwnerQuestion): FoundSkill[] =>
  found.filter((skill) => isFrom(skill, owner) && (words === owner || words.split(' ').some((word) => isNamed(skill, word))))

/** A word that nothing was found for, neither a skill nor someone's. It may be someone whose skills the list doesn't know. */
export const maybeOwner = (words: string, found: FoundSkill[]): string | undefined =>
  ownersFor(words).find(({ owner }) => !found.some((skill) => isFrom(skill, owner) || isNamed(skill, owner)))?.owner

const partsOf = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)

/** Whether a skill is named after a word. Asked for one word alone, the list has something for anything, even for nonsense, so its other results don't count. */
export function isNamed({ id, name }: Pick<FoundSkill, 'id' | 'name'>, word: string): boolean {
  const parts = partsOf(`${id} ${name}`)
  const asked = partsOf(word).map((each) => each.replace(/(?<=.{4})(?:ing|es|ed)$|(?<=.{3})s$/, ''))
  const begins = (start: string) => parts.some((part) => part.startsWith(start))
  return asked.length > 0 && (asked.every(begins) || begins(asked.join('')))
}

/** Joins lists in their order, each skill once. */
export const joinFound = (...lists: FoundSkill[][]): FoundSkill[] =>
  [...new Map(lists.flat().map((skill) => [`${skill.source}/${skill.id}`, skill])).values()].slice(0, MAX_FOUND)

/** One list from several answers. What more of them have, and higher up, comes first. */
export function mergeFound(answers: FoundSkill[][]): FoundSkill[] {
  if (answers.length === 1) return answers[0]
  const all = new Map<string, { skill: FoundSkill; score: number }>()
  for (const found of answers) {
    found.forEach((skill, place) => {
      const key = `${skill.source}/${skill.id}`
      all.set(key, { skill, score: (all.get(key)?.score ?? 0) + 1 / (10 + place) })
    })
  }
  return [...all.values()].sort((a, b) => b.score - a.score || b.skill.installs - a.skill.installs).slice(0, MAX_FOUND).map(({ skill }) => skill)
}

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
