import type { Session } from '../../core/merge'

/** What to say once these sessions wait for the person, or '' if `known` has them all. */
export function waitingWords(waiting: Pick<Session, 'key' | 'displayTitle'>[], known: ReadonlySet<string>): string {
  const added = waiting.filter(({ key }) => !known.has(key))
  if (!added.length) return ''
  return added.length === 1 ? `${added[0].displayTitle} is waiting for you.` : `${added.length} sessions are waiting for you.`
}
