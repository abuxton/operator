import { isNamed, mergeFound, questionsFor, readFound, type FoundSkill } from '../../core/skills-search'
import { readCapped } from '../read-capped'

const SEARCH = 'https://skills.sh/api/search'
const LIMIT_MS = 10_000

interface Options {
  fetch(url: string, init: RequestInit): Promise<Response>
  /** For tests. */
  url?: string
  limitMs?: number
}

/** Asks the public list at skills.sh with the words, and with the useful ones alone, and nothing else. One that fails only shows when the others found nothing. */
export async function searchSkills(words: string, options: Options): Promise<FoundSkill[]> {
  if (!words.trim()) throw new Error('Say what it should do.')
  const [whole, ...single] = questionsFor(words.trim())
  const answers = await Promise.allSettled([ask(whole, options), ...single.map(async (word) => (await ask(word, options)).filter((skill) => isNamed(skill, word)))])
  const found = answers.flatMap((each) => (each.status === 'fulfilled' ? [each.value] : []))
  const merged = mergeFound(found)
  if (!merged.length && answers[0].status === 'rejected') throw answers[0].reason
  return merged
}

async function ask(words: string, { fetch, url = SEARCH, limitMs = LIMIT_MS }: Options): Promise<FoundSkill[]> {
  let text: string
  try {
    const response = await fetch(`${url}?${new URLSearchParams({ q: words })}`, { signal: AbortSignal.timeout(limitMs), credentials: 'omit', redirect: 'error', headers: { accept: 'application/json' } })
    if (response.status === 429) throw new Refused('skills.sh got too many questions. Try again in a minute.')
    if (!response.ok) throw new Refused(`skills.sh answered with an error: ${response.status}. Try again later.`)
    text = await readCapped(response)
  } catch (error) {
    if (error instanceof Refused) throw error
    throw new Error((error as Error).name === 'TimeoutError' ? "skills.sh didn't answer in time. Try again later." : "skills.sh couldn't be reached. Are you online?", { cause: error })
  }
  let given: unknown
  try { given = JSON.parse(text) } catch { given = null }
  return readFound(given)
}

class Refused extends Error {}
