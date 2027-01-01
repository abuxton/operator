import { readFound, type FoundSkill } from '../../core/skills-search'
import { readCapped } from '../read-capped'

/** The two names of one site. One may send on to the other, and no other address is ever followed. */
const SEARCH = ['https://skills.sh/api/search', 'https://www.skills.sh/api/search']
const LIMIT_MS = 10_000

interface Options {
  fetch(url: string, init: RequestInit): Promise<Response>
  /** For tests. */
  url?: string
  limitMs?: number
}

/** Asks the public list at skills.sh with the words and nothing else. */
export async function searchSkills(words: string, { fetch, url, limitMs = LIMIT_MS }: Options): Promise<FoundSkill[]> {
  if (!words.trim()) throw new Error('Say what it should do.')
  const signal = AbortSignal.timeout(limitMs)
  const ask = (address: string) => fetch(`${address}?${new URLSearchParams({ q: words.trim() })}`, { signal, credentials: 'omit', redirect: 'error', headers: { accept: 'application/json' } })
  const [first, second] = url ? [url] : SEARCH
  let text: string
  try {
    const response = await ask(first).catch((error) => {
      if (!second || signal.aborted) throw error
      return ask(second)
    })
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
