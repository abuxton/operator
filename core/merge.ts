import type { SessionAnnotation, SessionRecord } from './contract'
import { sessionKey } from './session-key'

/** What the person added to a session. Kept by Operator, never in an agent's own files. */
export interface SessionMeta {
  tags: string[]
  notes: string
  pinned: boolean
  title?: string
  /** When the person archived it in Operator. Its agent doesn't know. */
  archivedAt?: string
}

export const EMPTY_META: SessionMeta = { tags: [], notes: '', pinned: false }

export interface Session extends Omit<SessionRecord, 'nativeId' | 'badges'> {
  key: string
  agent: string
  /** The one its data mostly comes from is first. */
  platforms: string[]
  badges: string[]
  /** Tags from the person's rules for folders, without those that are also their own. */
  folderTags: string[]
  displayTitle: string
  meta: SessionMeta
  /** Its platform is down or its last scan failed, so this may be out of date. */
  stale: boolean
  /** The person archived it here, and it hasn't been used since. */
  archived: boolean
  /** What can be done with it. */
  can: { detail: boolean; archive: boolean; remove: boolean; reveal: boolean }
}

interface Source { agent: string; platform: string; stale: boolean; methods: string[] }
export interface PlatformScan extends Source { records: SessionRecord[] }
export interface PlatformAnnotations extends Source { byId: Record<string, SessionAnnotation> }

/** Until the session is used again: what is at work must never be hidden. */
const isArchived = ({ archivedAt }: SessionMeta, { status, updatedAt }: Pick<SessionRecord, 'status' | 'updatedAt'>) =>
  archivedAt !== undefined && status !== 'running' && Date.parse(updatedAt) <= Date.parse(archivedAt)

const firstText = (...texts: (string | undefined)[]) => texts.map((text) => text?.trim()).find(Boolean)

/** One list from every platform's records (design spec, section 4.5), latest activity first. */
export function mergeSessions(
  scans: PlatformScan[],
  annotations: PlatformAnnotations[],
  meta: Map<string, SessionMeta>,
  tagsOfFolder: (cwd?: string) => string[] = () => [],
): Session[] {
  const found = new Map<string, { source: PlatformScan; record: SessionRecord }[]>()
  for (const source of scans) {
    for (const record of source.records) {
      const key = sessionKey(source.agent, record.nativeId)
      found.set(key, [...(found.get(key) ?? []), { source, record }])
    }
  }

  const sessions = [...found].map(([key, copies]): Session => {
    copies.sort((a, b) =>
      Date.parse(b.record.updatedAt) - Date.parse(a.record.updatedAt) || (a.source.platform < b.source.platform ? -1 : 1))
    const { agent } = copies[0].source
    // Later spreads win, so the base goes last. A field it lacks must not hide another's.
    const present = copies.map(({ record }) =>
      Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined)) as unknown as SessionRecord)
    const { nativeId, ...fields } = present.reduceRight((all, record) => ({ ...all, ...record }))
    if (fields.context) delete fields.contextMissing

    const notes = annotations.filter((source) => source.agent === agent && Object.hasOwn(source.byId, nativeId))
    const sources: Source[] = [...copies.map(({ source }) => source), ...notes]
    const has = (method: string) => sources.some(({ methods }) => methods.includes(method))
    const title = firstText(...copies.map(({ record }) => record.title), ...notes.map(({ byId }) => byId[nativeId].title))
    const mine = meta.get(key) ?? EMPTY_META
    const own = new Set(mine.tags.map((tag) => tag.toLowerCase()))

    return {
      ...fields,
      where: fields.where ?? notes.map(({ byId }) => byId[nativeId].where).find(Boolean),
      title,
      key,
      agent,
      platforms: [...new Set(sources.map(({ platform }) => platform))],
      badges: [...new Set([...copies.flatMap(({ record }) => record.badges ?? []), ...notes.flatMap(({ byId }) => byId[nativeId].badges ?? [])])],
      folderTags: tagsOfFolder(fields.cwd).filter((tag) => !own.has(tag.toLowerCase())),
      displayTitle: firstText(mine.title, title, fields.lastPrompt?.trim().split('\n')[0]) ?? 'UNTITLED',
      meta: mine,
      stale: copies.every(({ source }) => source.stale),
      archived: isArchived(mine, fields),
      can: { detail: has('detail'), archive: has('archive'), remove: has('remove'), reveal: has('revealRoots') },
    }
  })
  return sessions.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || (a.key < b.key ? -1 : 1))
}
