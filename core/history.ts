import { z } from 'zod'
import { sessionRecord } from './contract'
import type { PluginStatus, ScanInfo } from './plugins'
import { parseSessionKey } from './session-key'

/**
 * What Operator keeps of a session, for when its agent has deleted it. Parsing drops everything else, so no
 * title, prompt or note can get in. The folder is the one thing in it that isn't a number, a date or an id.
 */
const remembered = sessionRecord.pick({ cwd: true, createdAt: true, updatedAt: true, daily: true, usage: true }).extend({
  key: z.string().refine((key) => parseSessionKey(key) !== null, 'is not a session key'),
  /** The one its data mostly came from is first. */
  platforms: z.array(z.string()).min(1),
})

/** As it is in the file. */
export const keptSession = remembered.extend({ seenAt: z.iso.datetime() })
export type KeptSession = z.infer<typeof keptSession>
export interface RememberedSession extends KeptSession { agent: string }

/** The remembered sessions that are no longer on disk. */
export interface History {
  /** When Operator began to keep count. */
  began: string
  /** Where it is kept. */
  folder: string
  sessions: RememberedSession[]
  /** How many others may be gone too: nobody can say while their platform is off, starting or unreadable. */
  unchecked: number
}

/** Takes what is kept of a session, and leaves the rest. */
export const toKept = (session: z.input<typeof remembered>, seenAt: string): KeptSession =>
  ({ ...remembered.parse(session), seenAt })

/** Which file a session is in. It never changes while the session does. */
export const yearOf = ({ createdAt }: Pick<KeptSession, 'createdAt'>): string => String(new Date(createdAt).getUTCFullYear())

type Platforms = (Pick<PluginStatus, 'id' | 'state' | 'problem'> & Pick<ScanInfo, 'lastScanAt'>)[]

/**
 * The remembered sessions that are gone from disk. Those of a platform that is switched off, hasn't answered yet or
 * can't be read are left out: they may well still be there.
 */
export function goneFromDisk(
  remembered: RememberedSession[],
  listed: { key: string }[],
  platforms: Platforms,
): RememberedSession[] {
  const here = new Set(listed.map(({ key }) => key))
  const answered = new Set(platforms.filter(({ state, problem, lastScanAt }) => (state === 'unavailable'
    ? problem === 'not-installed' || problem === 'no-data'
    : state !== 'disabled' && lastScanAt)).map(({ id }) => id))
  return remembered.filter(({ key, platforms: [owner] }) => !here.has(key) && answered.has(owner))
}

/** How many remembered sessions are neither listed nor known to be gone. */
export function uncheckedCount(remembered: RememberedSession[], listed: { key: string }[], platforms: Platforms): number {
  const here = new Set(listed.map(({ key }) => key))
  return remembered.filter(({ key }) => !here.has(key)).length - goneFromDisk(remembered, listed, platforms).length
}
