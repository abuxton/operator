import type { SessionDetail, SessionRecord, ThreadRecord } from '../../core/contract'

export const COUNT = 24
const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

const TASKS = [
  'Fix login redirect', 'Bump dependencies', 'Add dark mode', 'Explain the build', 'Speed up search', 'Write release notes',
  'Tidy the parser', 'Trace a memory leak', 'Add retry to uploads', 'Compare queue libraries', 'Review the cache change', 'Split the big module',
]
const PROJECTS = ['harbour-web', 'tide-api', 'paper-lantern', 'copper-cli']
const TOOLS = ['Read', 'Edit', 'Bash', 'Search']
const SKILLS = ['write-tests', 'release-notes', 'tidy-code']
const STATUSES = ['running', 'idle', 'ended', 'unknown'] as const
const PLACES = ['terminal', 'editor', 'cloud', 'server'] as const
const BADGES = { terminal: ['CLI'], editor: ['VS CODE'], cloud: ['CLOUD'], server: [] }
/** The running ones, in order: one waits, one is done for now, and the last is from an agent that doesn't say. */
const NOW: Pick<SessionRecord, 'turn' | 'doing'>[] = [
  { turn: 'working', doing: 'editing' }, { turn: 'waiting' }, { turn: 'working', doing: 'running' },
  { turn: 'ready' }, { turn: 'working', doing: 'helpers' }, {},
]
const KINDS = ['coding', 'coding', 'research', 'review', 'chat'] as const

/** The same numbers every time (mulberry32). */
function random(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const localDay = (time: number) => {
  const date = new Date(time)
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
}

/**
 * 24 invented sessions, the same for the same `now`. Between them they have every status, kind and
 * thread kind, and every way for data to be missing.
 */
export function makeSessions(now: number): SessionRecord[] {
  const next = random(1999)
  const upTo = (max: number) => Math.floor(next() * max)
  const iso = (time: number) => new Date(time).toISOString()

  return Array.from({ length: COUNT }, (_, index): SessionRecord => {
    const status = STATUSES[index % STATUSES.length]
    const kind = KINDS[Math.floor(index / 4) % KINDS.length]
    const running = status === 'running'
    const turn = running ? NOW[index / 4].turn : undefined
    // The one that is done was left alone for a while, so the rabbit can visit it.
    const updated = now - (turn === 'ready' ? 12 * MINUTE : 0) - (running ? upTo(MINUTE) : status === 'idle' ? upTo(10 * MINUTE) : 20 * MINUTE + upTo(3 * DAY))
    const created = updated - 5 * MINUTE - upTo(5 * 60 * MINUTE)
    const task = TASKS[index % TASKS.length]
    // The demo desktop app names the ones that started there, and session 11 is from a version that didn't say.
    const where = index % 3 && index !== 10 ? PLACES[Math.floor(index * 2 / 3) % PLACES.length] : undefined
    const project = PROJECTS[upTo(PROJECTS.length)]
    const calls = 1 + upTo(80)
    const files = upTo(12)
    const window = index % 3 ? 200_000 : 1_000_000
    const peak = Math.round(window * (0.05 + next() * 0.9))
    const inputTokens = peak * (1 + upTo(6))
    const outputTokens = 500 + upTo(40_000)
    const model = index % 2 ? 'demo-large' : 'demo-small'
    const tokens = { inputTokens, outputTokens, cacheReadTokens: Math.round(inputTokens * 0.7), cacheCreationTokens: Math.round(inputTokens * 0.1) }

    const threads: ThreadRecord[] = [
      { id: 'tools', kind: 'tools', label: 'Tools', running, count: calls, lastAt: iso(updated) },
      ...(files ? [{ id: 'files', kind: 'files' as const, label: 'Files', running: running && index % 8 === 0, count: files, lastAt: iso(updated) }] : []),
      ...Array.from({ length: index % 3 }, (_, n) => ({
        id: `agent-${n}`, kind: 'subagent' as const, label: n ? 'Explore' : 'Review', running: running && !n, count: 1 + upTo(20), lastAt: iso(updated),
      })),
      ...(index % 4 === 1 ? [] : [{ id: 'skill-0', kind: 'skill' as const, label: SKILLS[index % SKILLS.length], running: false, count: 1 + upTo(4), lastAt: iso(updated) }]),
    ]

    return {
      nativeId: `demo-${String(index + 1).padStart(2, '0')}`,
      // Session 6 has only its prompt to go by, and session 7 has nothing.
      ...(index === 5 || index === 6 ? {} : { title: task }),
      ...(index === 6 ? {} : { lastPrompt: `${task} in ${project}.\nKeep the change small.` }),
      ...(index === 7 ? {} : { cwd: `/home/demo/${project}`, repository: `demo/${project}`, branch: index % 2 ? 'main' : `feature/${index}` }),
      createdAt: iso(created),
      updatedAt: iso(updated),
      status,
      ...(running ? NOW[index / 4] : {}),
      ...(where ? { where } : {}),
      kind,
      promptCount: index === 6 ? 0 : 1 + upTo(12),
      toolsUsed: TOOLS.slice(0, 1 + upTo(TOOLS.length)),
      agentTypes: index % 3 ? ['Review', 'Explore'].slice(0, index % 3) : [],
      models: [model],
      agentVersion: '1.0.0',
      ...(index === 8 ? { contextMissing: 'pruned' as const }
        : index === 9 ? { contextMissing: 'not-recorded' as const }
          : { context: { peak, initial: Math.round(peak * 0.2), window, estimated: index % 5 === 0 } }),
      ...(index === 9 ? {} : {
        usage: { ...tokens, ...(index % 5 ? { totalCostUSD: Math.round(outputTokens / 10) / 1000 } : {}), byModel: [{ model, ...tokens }] },
        daily: [{ date: localDay(updated), inputTokens, outputTokens }],
      }),
      // Session 11 is from a version that didn't report threads.
      ...(index === 10 ? {} : { threads }),
      ...(where ? { badges: BADGES[where] } : {}),
      continueCommand: `demo-agent --continue demo-${String(index + 1).padStart(2, '0')}`,
    }
  })
}

export function makeDetail(session: SessionRecord): SessionDetail {
  const start = Date.parse(session.createdAt)
  const step = (Date.parse(session.updatedAt) - start) / 10
  const { peak = 0, window = 200_000 } = session.context ?? {}
  return {
    userMessages: Array.from({ length: session.promptCount }, (_, n) => ({
      content: n ? `Now do part ${n + 1}.` : (session.lastPrompt ?? ''),
      model: session.models[0],
      timestamp: new Date(start + n * step / 2).toISOString(),
    })),
    tokenHistory: session.context ? Array.from({ length: 11 }, (_, n) => {
      const tokens = Math.round(peak * (0.2 + n * 0.08))
      return { timestamp: new Date(start + n * step).toISOString(), tokens, utilisation: (tokens / window) * 100 }
    }) : [],
    // The first demo session was compacted half-way.
    compactions: session.nativeId === 'demo-01' ? [{ timestamp: new Date(start + 5 * step).toISOString(), triggerUtilisation: 60, forced: false }] : [],
    filesModified: Array.from({ length: session.threads?.find(({ kind }) => kind === 'files')?.count ?? 0 }, (_, n) =>
      `${session.cwd ?? ''}/src/part-${n + 1}.ts`),
    subagents: (session.threads ?? []).filter(({ kind }) => kind === 'subagent').map((thread) => ({
      agentId: thread.id, type: thread.label, peakTokens: 12_000, outputTokens: 900, toolCalls: thread.count ?? 0,
    })),
  }
}
