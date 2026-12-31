import { z } from 'zod'
import type { Release, UpdateStatus } from '../core/api'
import { isNewer } from '../core/version'

const LATEST = 'https://api.github.com/repos/abuxton/operator/releases/latest'
const RELEASES = 'https://github.com/abuxton/operator/releases/'
const LIMIT_MS = 10_000
const LIMIT_BYTES = 1_000_000

export const CHECK_EVERY_MS = 24 * 3_600_000
/** How often to look whether a day has passed. One long timer would lose the time a laptop spends asleep. */
const LOOK_EVERY_MS = 3_600_000

type News = Pick<UpdateStatus, 'state' | 'latest'>

const answer = z.object({
  tag_name: z.string().max(100),
  // Opened in the browser, so it has to be a page of this project. Parsed first, because `..` could lead out of it.
  html_url: z.string().max(500).refine((url) => URL.canParse(url) && new URL(url).href.startsWith(RELEASES)),
})

async function readCapped(response: Response): Promise<string> {
  const reader = response.body?.getReader()
  const decoder = new TextDecoder()
  let [text, size] = ['', 0]
  for (let part = await reader?.read(); part && !part.done; part = await reader?.read()) {
    size += part.value.byteLength
    if (size > LIMIT_BYTES) {
      await reader?.cancel()
      throw new Error('The answer is too large')
    }
    text += decoder.decode(part.value, { stream: true })
  }
  return text + decoder.decode()
}

export interface Updates {
  status(): News
  /** Asks GitHub now. Never fails: `status` says how it went. */
  check(): Promise<void>
  /** Checks now and then daily, while the setting is on. */
  start(): void
  settingChanged(): void
  stop(): void
}

/** Asks GitHub for the latest release. Drafts and release candidates don't count. */
export function createUpdates({ version, url = LATEST, fetch, enabled, onChange }: {
  version: string
  url?: string
  fetch(url: string, init: RequestInit): Promise<Response>
  enabled(): boolean
  onChange(): void
}): Updates {
  let news: News = { state: 'unknown' }
  let checkedAt = -Infinity
  let running: Promise<void> | undefined
  let timer: ReturnType<typeof setInterval> | undefined

  const use = (next: News) => {
    if (JSON.stringify(next) === JSON.stringify(news)) return
    news = next
    onChange()
  }

  async function latest(): Promise<Release | null> {
    const response = await fetch(url, {
      headers: { accept: 'application/vnd.github+json' }, credentials: 'omit', signal: AbortSignal.timeout(LIMIT_MS),
    })
    // There is no release yet.
    if (response.status === 404) return null
    if (!response.ok) throw new Error(`GitHub answered ${response.status}`)
    const found = answer.parse(JSON.parse(await readCapped(response)))
    return isNewer(found.tag_name, version) ? { version: found.tag_name.replace(/^v/, ''), url: found.html_url } : null
  }

  async function ask(): Promise<void> {
    checkedAt = Date.now()
    try {
      const found = await latest()
      use(found ? { state: 'newer', latest: found } : { state: 'newest' })
    } catch (error) {
      // Being offline is ordinary, and a release found earlier is still there.
      console.warn('Could not check for a new version:', error instanceof Error ? error.message : error)
      if (news.state !== 'newer') use({ state: 'failed' })
    }
  }

  const check = () => running ??= ask().finally(() => { running = undefined })
  const checkIfDue = () => { if (enabled() && Date.now() - checkedAt >= CHECK_EVERY_MS) void check() }

  return {
    status: () => news,
    check,
    start() {
      checkIfDue()
      timer = setInterval(checkIfDue, LOOK_EVERY_MS)
    },
    settingChanged() {
      if (enabled()) return checkIfDue()
      checkedAt = -Infinity
      use({ state: 'unknown' })
    },
    stop() { clearInterval(timer) },
  }
}
