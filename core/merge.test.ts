import { describe, expect, it } from 'vitest'
import type { SessionRecord } from './contract'
import { record } from './contract/fixtures'
import { mergeSessions, type PlatformAnnotations, type PlatformScan, type SessionMeta } from './merge'

const scan = (platform: string, records: SessionRecord[], over: Partial<PlatformScan> = {}): PlatformScan =>
  ({ agent: platform.split('/')[0], platform, records, stale: false, methods: ['scan'], ...over })
const notes = (platform: string, byId: PlatformAnnotations['byId']): PlatformAnnotations =>
  ({ agent: platform.split('/')[0], platform, byId, stale: false, methods: ['annotate'] })
const none = new Map<string, SessionMeta>()
const EARLY = '2026-01-01T10:00:00.000Z'
const LATE = '2026-01-01T12:00:00.000Z'

describe('mergeSessions', () => {
  it("adds the tags of a session's folder, except those that are the person's own", () => {
    const own = new Map<string, SessionMeta>([['acme:s1', { tags: ['Web'], notes: '', pinned: false }]])
    const sessions = mergeSessions([scan('acme/cli', [record({ cwd: '/work' })])], [], own, (cwd) => [`in ${cwd}`, 'web'])
    expect(sessions[0]).toMatchObject({ folderTags: ['in /work'], meta: { tags: ['Web'] } })
  })

  it('joins one id from two platforms, on the later record, filling its gaps', () => {
    const sessions = mergeSessions([
      scan('acme/cli', [record({ updatedAt: EARLY, title: 'Old', branch: 'main', badges: ['A'] })], { methods: ['scan', 'detail'] }),
      scan('acme/desktop', [record({ updatedAt: LATE, title: 'New', badges: ['B', 'A'] })], { methods: ['scan', 'archive', 'revealRoots'] }),
    ], [], none)
    expect(sessions).toHaveLength(1)
    expect(sessions[0]).toMatchObject({
      key: 'acme:s1', agent: 'acme', platforms: ['acme/desktop', 'acme/cli'], displayTitle: 'New', branch: 'main', updatedAt: LATE,
      badges: ['B', 'A'], can: { detail: true, archive: true, remove: false, reveal: true },
    })
    expect(sessions[0]).not.toHaveProperty('nativeId')
  })

  it('compares times, not their text, and prefers the first platform id when they tie', () => {
    const [session] = mergeSessions([
      scan('acme/desktop', [record({ updatedAt: '2026-01-01T12:00:00+02:00', title: 'Desktop' })]),
      scan('acme/cli', [record({ updatedAt: EARLY, title: 'CLI' })]),
    ], [], none)
    expect(session.displayTitle).toBe('CLI')
  })

  it('keeps a session archived until it is used again', () => {
    const archived = (over: Partial<SessionRecord>, archivedAt?: string) => mergeSessions([scan('acme/cli', [record(over)])], [],
      new Map<string, SessionMeta>([['acme:s1', { tags: [], notes: '', pinned: false, archivedAt }]]))[0].archived
    expect(archived({ updatedAt: EARLY, status: 'ended' })).toBe(false)
    expect(archived({ updatedAt: EARLY, status: 'ended' }, LATE)).toBe(true)
    expect(archived({ updatedAt: LATE, status: 'unknown' }, LATE)).toBe(true)
    expect(archived({ updatedAt: LATE, status: 'ended' }, EARLY)).toBe(false)
    // Open again, although nothing was said yet.
    expect(archived({ updatedAt: EARLY, status: 'running' }, LATE)).toBe(false)
  })

  it('keeps two agents apart when they use the same id', () => {
    expect(mergeSessions([scan('acme/cli', [record()]), scan('beta/cli', [record()])], [], none).map(({ key }) => key).sort())
      .toEqual(['acme:s1', 'beta:s1'])
  })

  it('adds annotations without overwriting, and ignores ids nobody scanned', () => {
    const extra = notes('acme/desktop', { s1: { title: 'From desktop', badges: ['CHAT'] }, s2: { title: 'From desktop' }, s9: { title: 'Ghost' } })
    const sessions = mergeSessions([scan('acme/cli', [record({ title: 'Own' }), record({ nativeId: 's2' })])], [extra], none)
    expect(sessions.map(({ key, displayTitle, badges, platforms }) => ({ key, displayTitle, badges, platforms }))).toEqual([
      { key: 'acme:s1', displayTitle: 'Own', badges: ['CHAT'], platforms: ['acme/cli', 'acme/desktop'] },
      { key: 'acme:s2', displayTitle: 'From desktop', badges: [], platforms: ['acme/cli', 'acme/desktop'] },
    ])
  })

  it('shows a rename, then a title, then the first line of the prompt, then UNTITLED', () => {
    const title = (over: Partial<SessionRecord>, rename?: string) => {
      const meta = new Map(rename ? [['acme:s1', { tags: [], notes: '', pinned: false, title: rename }]] : [])
      return mergeSessions([scan('acme/cli', [record(over)])], [notes('acme/desktop', { s1: { title: 'Annotated' } })], meta)[0].displayTitle
    }
    expect(title({ title: 'Own' }, 'Mine')).toBe('Mine')
    expect(title({ title: 'Own' })).toBe('Own')
    expect(title({ title: '  ' })).toBe('Annotated')
    const bare = (over: Partial<SessionRecord>) => mergeSessions([scan('acme/cli', [record(over)])], [], none)[0].displayTitle
    expect(bare({ lastPrompt: '\n  Fix it\nplease' })).toBe('Fix it')
    expect(bare({})).toBe('UNTITLED')
  })

  it('is stale only when every platform that found the session is', () => {
    const both = (cli: boolean, desktop: boolean) => mergeSessions([
      scan('acme/cli', [record()], { stale: cli }), scan('acme/desktop', [record()], { stale: desktop }),
    ], [], none)[0].stale
    expect([both(true, true), both(true, false), both(false, false)]).toEqual([true, false, false])
  })

  it('lists the latest activity first', () => {
    const sessions = mergeSessions([scan('acme/cli', [record({ updatedAt: EARLY }), record({ nativeId: 's2', updatedAt: LATE })])], [], none)
    expect(sessions.map(({ key }) => key)).toEqual(['acme:s2', 'acme:s1'])
  })
})
