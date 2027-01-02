import type { SessionLink, SkillLink } from './api'
import type { ThreadRecord } from './contract'
import { contextShare } from './format'
import { DOINGS, doingOf, fullnessOf, NOT_KNOWN, NOTHING, PLACES, STATES, stateOf, type Mark } from './marks'
import type { Session } from './merge'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
/** How long a finished subagent keeps its stream. */
const FINISHED_FOR = 10 * MINUTE
/** Subagents and skills together. */
const MOST_EXTRAS = 5
const DIMMEST = 0.25
/** The speed of what has ended or is stale: a drizzle, because the rain never stops. */
const SLOWEST = 0.05

export type StreamLink = { to: 'session'; key: string; anchor?: string } | { to: 'skill'; name: string; agent: string }

/** One of a session's five streams. */
export interface WorkloadStream {
  /** Unique within its session. */
  id: string
  /** `main` is the conversation, with its agent's letter or icon at the top. */
  kind: 'main' | 'where' | 'state' | 'doing' | 'context'
  /** What is at its top, unless it is `main`. */
  mark?: Mark
  /** What it spells. */
  label: string
  /** 0 to 1. */
  speed: number
  /** 0 to 1. */
  length: number
  /** 0 to 1: how recently it did something. */
  brightness: number
  link: StreamLink
}

/** A part of a session that can be opened: the conversation, its tools, its files, a subagent or a skill. */
export interface SessionPart { id: string; label: string; link: StreamLink }

/** One session, as streams that stay side by side. */
export interface StreamGroup {
  key: string
  agent: string
  status: Session['status']
  stale: boolean
  /** When it last did something, in milliseconds. */
  activeAt: number
  /** It can't go on without the person. */
  waiting: boolean
  streams: WorkloadStream[]
  parts: SessionPart[]
}

const SPEED: Record<Session['status'], number> = { running: 1, idle: 0.25, unknown: 0.1, ended: SLOWEST }

/**
 * The sessions running now or active in the last `windowHours`, by when they began, so that they don't jump about.
 * Archived ones stay out.
 */
export function toGroups(sessions: Session[], now: number, { windowHours }: { windowHours: number }): StreamGroup[] {
  const reach = windowHours * HOUR
  return sessions
    .filter(({ archived, status, updatedAt }) => !archived && (status === 'running' || now - Date.parse(updatedAt) <= reach))
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || (a.key < b.key ? -1 : 1))
    .map((session) => toGroup(session, now, reach))
}

function toGroup(session: Session, now: number, reach: number): StreamGroup {
  const { key, agent, status, stale, displayTitle, context, updatedAt, where } = session
  const activeAt = Date.parse(updatedAt)
  const brightness = (at: number) => {
    const age = Math.max(0, now - at - MINUTE) / Math.max(1, reach - MINUTE)
    return Math.max(DIMMEST, 1 - age * (1 - DIMMEST))
  }

  const threads = status === 'ended' ? [] : shownThreads(session.threads ?? [], now)
  const state = stateOf(session)
  const doing = doingOf(session)
  const link: StreamLink = { to: 'session', key }
  const used = contextShare(context)
  const calls = threads.find(({ kind }) => kind === 'tools')?.count ?? 0
  const speed = stale ? SLOWEST : SPEED[status === 'running' && (state === 'waiting' || state === 'idle') ? 'idle' : status]
  const bright = Math.max(brightness(activeAt), ...threads.map((thread) => brightness(lastAt(thread, now))))
  const stream = (kind: WorkloadStream['kind'], label: string, length: number, mark?: Mark): WorkloadStream =>
    ({ id: kind, kind, label, mark, speed, length, brightness: bright, link: kind === 'context' ? { ...link, anchor: 'session-context' } : link })

  return {
    key, agent, status, stale, activeAt,
    waiting: state === 'waiting' && !stale,
    streams: [
      stream('main', displayTitle, 0.6),
      stream('where', [where ? PLACES[where] : NOT_KNOWN, projectOf(session)].filter(Boolean).join(' '), 0.45, where ?? 'unknown'),
      stream('state', state ? STATES[state] : NOT_KNOWN, 0.6, state ?? 'unknown'),
      stream('doing', doing === 'nothing' ? NOTHING : doing ? DOINGS[doing] : NOT_KNOWN, Math.min(1, 0.15 + Math.log10(calls + 1) / 3), doing ?? 'unknown'),
      stream('context', used ? `${used.text} of context` : 'Context not known', used ? 0.15 + 0.85 * Math.min(1, used.share) : 0.3, fullnessOf(context) ?? 'unknown'),
    ],
    parts: [{ id: 'main', label: 'Conversation', link }, ...threads.map(({ id, kind, label, count }): SessionPart => ({
      id: `${kind}:${id}`,
      label: count !== undefined && (kind === 'tools' || kind === 'files') ? `${label} ${count}` : label,
      link: kind === 'skill' ? { to: 'skill', name: label, agent }
        : { to: 'session', key, anchor: kind === 'subagent' ? `session-subagent-${id}` : `session-${kind}` },
    }))],
  }
}

const projectOf = ({ repository, cwd }: Session): string | undefined => repository || cwd?.split(/[\\/]/).filter(Boolean).at(-1)

/** A running subagent is at work now, whenever it last wrote something. */
const lastAt = ({ kind, running, lastAt: at }: ThreadRecord, now: number): number =>
  (kind === 'subagent' && running ? now : at ? Date.parse(at) : -Infinity)

function shownThreads(threads: ThreadRecord[], now: number): ThreadRecord[] {
  const of = (kind: ThreadRecord['kind']) => threads.filter((thread) => thread.kind === kind)
  const extras = [...of('subagent').filter((thread) => now - lastAt(thread, now) <= FINISHED_FOR), ...of('skill')]
    .sort((a, b) => (lastAt(b, now) === lastAt(a, now) ? 0 : lastAt(b, now) - lastAt(a, now)))
    .slice(0, MOST_EXTRAS)
  return [
    ...of('tools').slice(0, 1),
    ...of('files').slice(0, 1),
    ...extras.filter(({ kind }) => kind === 'subagent'),
    ...extras.filter(({ kind }) => kind === 'skill'),
  ]
}

/** The place of a stream or a part in its session. */
export const sessionLink = (group: StreamGroup, stream: Pick<SessionPart, 'link'>): SessionLink =>
  (stream.link.to === 'session' ? { key: stream.link.key, anchor: stream.link.anchor } : { key: group.key, anchor: 'session-skills' })

/** Where a stream or a part leads. A skill that isn't installed any more leads to its place in the session. */
export const streamLink = (group: StreamGroup, stream: Pick<SessionPart, 'link'>): SessionLink | SkillLink => {
  const session = sessionLink(group, stream)
  return stream.link.to === 'skill' ? { skill: stream.link.name, agent: stream.link.agent, session } : session
}

/** `tokensToday` is null when no agent reports tokens by day. `covers` lists the agents that do. */
export function workloadSummary(sessions: Session[], now: number): { running: number; tokensToday: number | null; covers: string[] } {
  const day = new Date(now)
  const today = [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
  const reporting = sessions.filter(({ daily }) => daily)
  const tokens = reporting.flatMap(({ daily }) => daily!)
    .filter(({ date }) => date === today)
    .reduce((sum, day) => sum + (day.totalTokens ?? day.inputTokens + day.outputTokens), 0)
  return {
    running: sessions.filter(({ status }) => status === 'running').length,
    tokensToday: reporting.length ? tokens : null,
    covers: [...new Set(reporting.map(({ agent }) => agent))],
  }
}
