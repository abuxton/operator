import { contextShare } from './format'
import { stateOf } from './marks'
import type { Session } from './merge'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
/** An agent that was done this recently may still have the person's eyes on it. */
const LEFT_FOR = 10 * MINUTE
/** What was done longer ago is no news. */
const NEWS_FOR = 24 * HOUR
const NEARLY_FULL = 0.9

/** A session that is worth a look although it can go on without the person, and why. */
export type Visit = { key: string } & ({ why: 'done'; since: number } | { why: 'full'; used: string })

/**
 * Where the rabbit goes on one of its rare visits. Only to an open session: one that ended was mostly closed by
 * the person. A session that waits has a rabbit of its own (src/rain/rabbit.ts).
 */
export function pickRabbitSession(sessions: Session[], { opened, visited, now }: {
  /** When the person last opened each session in Operator. */
  opened: ReadonlyMap<string, number>
  visited: ReadonlySet<string>
  now: number
}): Visit | null {
  const open = sessions.filter((session) => session.status === 'running' && !session.stale && stateOf(session) !== 'waiting' && !visited.has(session.key))
  const done = open.filter(({ turn }) => turn === 'ready')
    .map(({ key, updatedAt }) => ({ key, why: 'done' as const, since: Date.parse(updatedAt) }))
    .filter(({ key, since }) => now - since >= LEFT_FOR && now - since <= NEWS_FOR && (opened.get(key) ?? -Infinity) < since)
    .sort((a, b) => b.since - a.since)
  if (done.length) return done[0]
  for (const { key, context } of open) {
    const used = contextShare(context)
    if (used && used.share >= NEARLY_FULL && !opened.has(key)) return { key, why: 'full', used: used.text }
  }
  return null
}

/** Why it came, in a few words. */
export function visitWords(visit: Visit, now: number): string {
  if (visit.why === 'full') return `${visit.used} OF CONTEXT USED`
  const minutes = Math.floor((now - visit.since) / MINUTE)
  return minutes < 60 ? `DONE ${minutes} MIN AGO` : `DONE ${Math.floor(minutes / 60)} H AGO`
}
