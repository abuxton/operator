import { parseRecords, PlatformError, type ActionResult, type PlatformProblem, type SessionAnnotation, type SessionDetail, type SessionRecord } from '../core/contract'
import { mergeSessions, type Session, type SessionMeta } from '../core/merge'
import { cleanMeta } from '../core/session-meta'
import type { PluginStatus, ScanInfo } from '../core/plugins'
import { parseSessionKey } from '../core/session-key'
import type { MetaStore } from './meta-store'
import type { HostManager } from './plugins/host-manager'

const SCAN_EVERY = 10_000
/** How many of those pass between two scans while nothing but the icon in the menu bar shows. */
const SLOWLY = 3

type HostStatus = Pick<PluginStatus, 'id' | 'kind' | 'agent' | 'packageId' | 'state' | 'methods'>

/** The parts of the host manager this needs. */
export interface SessionHost extends Pick<HostManager, 'call' | 'recheck' | 'log' | 'onChange'> {
  status(): HostStatus[]
}

export interface SessionStore {
  start(): void
  stop(): void
  list(): Session[]
  /** Null when the session is no longer there. */
  detail(key: string): Promise<SessionDetail | null>
  /** Changes the person's own tags, notes, pin and name, and says so at once. */
  setMeta(key: string, patch: Partial<SessionMeta>): Promise<ActionResult>
  /** Hides a session until it is used again, or shows it again. Only Operator knows; its agent's files stay as they are. */
  setArchived(key: string, archived: boolean): Promise<ActionResult>
  /** The folders that its platforms let Operator show. */
  revealRoots(key: string): Promise<string[]>
  /** Scans now, and settles when every platform has answered. */
  refresh(): Promise<void>
  /** Works the list out again, after a change to what the person added to sessions. */
  reread(): void
  info(platformId: string): ScanInfo & { error?: string; problem?: PlatformProblem }
  onChange(listener: () => void): void
  /** After each answer of a platform, whether or not a session changed. `startedAt` is when it was asked. */
  onScan(listener: (platform: string, startedAt: number) => void): void
}

/** What one platform last said. */
interface Platform {
  agent: string
  methods: string[]
  records: SessionRecord[]
  byId: Record<string, SessionAnnotation>
  stale: boolean
  unreadable: number
  lastScanAt?: string
  error?: string
  /** Which kind of problem the error is. */
  problem?: PlatformProblem
  problems?: string
  busy?: Promise<void>
}

export function createSessionStore({ host, meta, folderTags, isVisible, isWatched = () => false }: {
  host: SessionHost
  meta: Pick<MetaStore, 'all' | 'set'>
  /** The tags that a session gets from its folder. */
  folderTags(cwd?: string): string[]
  isVisible(): boolean
  /** Whether sessions still matter while no window shows. */
  isWatched?(): boolean
}): SessionStore {
  const platforms = new Map<string, Platform>()
  const changeListeners: (() => void)[] = []
  const scanListeners: ((platform: string, startedAt: number) => void)[] = []
  let sessions: Session[] = []
  let sent = '[]'
  let timer: ReturnType<typeof setInterval> | undefined

  function update(): void {
    const sources = [...platforms].map(([platform, entry]) => ({ platform, ...entry }))
    const next = mergeSessions(sources, sources, meta.all(), folderTags)
    const text = JSON.stringify(next)
    if (text === sent) return
    sessions = next
    sent = text
    changeListeners.forEach((listener) => listener())
  }

  /** Runs one call to a platform at a time. Its result counts only if the platform wasn't switched off meanwhile. */
  function ask(status: HostStatus, work: (entry: Platform) => Promise<() => void>): Promise<void> {
    const entry: Platform = platforms.get(status.id)
      ?? { agent: status.agent, methods: status.methods, records: [], byId: {}, stale: false, unreadable: 0 }
    platforms.set(status.id, entry)
    entry.methods = status.methods
    entry.busy ??= (async () => {
      const startedAt = Date.now()
      try {
        const apply = await work(entry)
        if (platforms.get(status.id) !== entry) return
        apply()
        entry.stale = false
        entry.error = undefined
        entry.problem = undefined
        entry.lastScanAt = new Date().toISOString()
      } catch (error) {
        entry.stale = true
        entry.error = (error as Error).message
        entry.problem = error instanceof PlatformError ? error.problem : undefined
      } finally {
        entry.busy = undefined
      }
      if (platforms.get(status.id) !== entry) return
      update()
      scanListeners.forEach((listener) => listener(status.id, startedAt))
    })()
    return entry.busy
  }

  const scan = (status: HostStatus) => ask(status, async (entry) => {
    const { records, rejected, problems } = parseRecords(await host.call(status.id, 'scan', []))
    return () => {
      entry.records = records
      entry.unreadable = rejected
      const text = problems.slice(0, 20).join('; ')
      if (text && text !== entry.problems) host.log(status.packageId, 'warn', `${status.id}: ${rejected} unreadable. ${text}`)
      entry.problems = text
    }
  })

  const annotate = async (status: HostStatus) => {
    // An answer still on its way is about the sessions of before, so this one may not join it.
    const busy = platforms.get(status.id)?.busy
    if (busy) {
      await busy
      if (!platformStatuses().some(({ id, state }) => id === status.id && state === 'ready')) return
    }
    const ids = [...platforms.values()].filter(({ agent }) => agent === status.agent)
      .flatMap(({ records }) => records.map(({ nativeId }) => nativeId))
    return ask(status, async (entry) => {
      const byId = await host.call(status.id, 'annotate', [[...new Set(ids)]])
      return () => { entry.byId = byId }
    })
  }

  /** Scans these platforms, then asks the ones that annotate about what was found. */
  async function scanAll(statuses: HostStatus[]): Promise<void> {
    const ready = statuses.filter(({ state }) => state === 'ready')
    await Promise.all([...new Set(ready.map(({ agent }) => agent))].map(async (agent) => {
      const mine = ready.filter((status) => status.agent === agent)
      await Promise.all(mine.filter(({ methods }) => methods.includes('scan')).map(scan))
      const now = platformStatuses().filter((status) => status.agent === agent && status.state === 'ready')
      await Promise.all(now.filter(({ methods }) => methods.includes('annotate')).map(annotate))
    }))
  }

  const platformStatuses = () => host.status().filter(({ kind }) => kind === 'platform')

  /** A session with its platforms that have a method, the one its data mostly comes from first. */
  function find(key: string, method: string) {
    const parts = parseSessionKey(key)
    const session = parts && sessions.find((candidate) => candidate.key === key)
    if (!session) return null
    const able = platformStatuses().filter(({ id, methods }) => session.platforms.includes(id) && methods.includes(method))
    able.sort((a, b) => session.platforms.indexOf(a.id) - session.platforms.indexOf(b.id))
    return { nativeId: parts.nativeId, able: able.map(({ id }) => id) }
  }

  async function refresh(): Promise<void> {
    const statuses = platformStatuses()
    await Promise.all([
      ...statuses.filter(({ state }) => state === 'unavailable').map(({ id }) => host.recheck(id)),
      scanAll(statuses),
    ])
    // After the scan, so that a plugin can answer from what it just saw.
    await Promise.all(statuses.filter(({ state }) => state === 'ready').map(({ id }) => host.recheck(id)))
  }

  host.onChange(() => {
    const back: HostStatus[] = []
    for (const status of platformStatuses()) {
      const entry = platforms.get(status.id)
      if (status.state === 'ready') {
        if (!entry || (entry.stale && !entry.busy)) back.push(status)
      } else if (status.state === 'disabled' || status.state === 'unavailable') {
        platforms.delete(status.id)
      } else if (entry) {
        entry.stale = true
      }
    }
    update()
    void scanAll(back)
  })

  return {
    start() {
      let passed = 0
      timer = setInterval(() => {
        passed++
        if (!isVisible() && !(isWatched() && passed >= SLOWLY)) return
        passed = 0
        void refresh()
      }, SCAN_EVERY)
      void refresh()
    },
    stop() { clearInterval(timer) },
    list: () => sessions,
    async detail(key) {
      const found = find(key, 'detail')
      for (const id of found?.able ?? []) {
        const detail = await host.call(id, 'detail', [found!.nativeId])
        if (detail) return detail
      }
      return null
    },
    async setMeta(key, patch) {
      try {
        if (!sessions.some((session) => session.key === key)) throw new Error('this session is no longer there.')
        await meta.set(key, cleanMeta(patch))
      } catch (error) {
        return { ok: false, error: `Couldn't save: ${(error as Error).message}` }
      }
      update()
      return { ok: true }
    },
    async setArchived(key, archived) {
      const session = sessions.find((candidate) => candidate.key === key)
      if (!session) return { ok: false, error: 'This session is no longer there.' }
      if (archived && session.status === 'running') return { ok: false, error: 'This session is still running. Close it in its agent first.' }
      // Not before its last activity, which another clock may have written.
      const archivedAt = archived ? new Date(Math.max(Date.now(), Date.parse(session.updatedAt))).toISOString() : undefined
      try {
        await meta.set(key, { archivedAt })
      } catch (error) {
        return { ok: false, error: `Couldn't save: ${(error as Error).message}` }
      }
      update()
      return { ok: true }
    },
    async revealRoots(key) {
      const found = find(key, 'revealRoots')
      return (await Promise.all((found?.able ?? []).map((id) => host.call(id, 'revealRoots', [found!.nativeId])))).flat()
    },
    refresh,
    reread: update,
    info(platformId) {
      const entry = platforms.get(platformId)
      if (!entry) return { sessions: 0, unreadable: 0 }
      const { records, byId, unreadable, lastScanAt, error, problem } = entry
      return { sessions: records.length || Object.keys(byId).length, unreadable, lastScanAt, error, problem }
    },
    onChange(listener) { changeListeners.push(listener) },
    onScan(listener) { scanListeners.push(listener) },
  }
}
