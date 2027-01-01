import type { SessionLink } from './api'
import type { ThreadRecord } from './contract'
import { contextShare } from './format'
import type { Session } from './merge'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
/** How long a finished subagent keeps its stream. */
const FINISHED_FOR = 10 * MINUTE
/** Subagents and skills together. With main, tools and files that makes 8. */
const MOST_EXTRAS = 5
const DIMMEST = 0.25
/** A session falls as at least this many streams. */
const FEWEST = 3
/** The speed of what has ended or is stale: a drizzle, because the rain never stops. */
const SLOWEST = 0.05

export type StreamLink = { to: 'session'; key: string; anchor?: string } | { to: 'skill'; name: string; agent: string }

/** One thing a session is doing. */
export interface WorkloadStream {
  /** Unique within its session. */
  id: string
  /** `about` says something about the session, such as its project. */
  kind: 'main' | 'about' | ThreadRecord['kind']
  label: string
  /** 0 to 1. */
  speed: number
  /** 0 to 1. */
  length: number
  /** 0 to 1: how recently it did something. */
  brightness: number
  link: StreamLink
}

/** One session, as streams that stay side by side. */
export interface StreamGroup {
  key: string
  agent: string
  status: Session['status']
  stale: boolean
  /** When it last did something, in milliseconds. */
  activeAt: number
  streams: WorkloadStream[]
}

const SPEED: Record<Session['status'], number> = { running: 1, idle: 0.25, unknown: 0.1, ended: SLOWEST }

/** The sessions running now or active in the last `windowHours`, by when they began, so that they don't jump about. */
export function toGroups(sessions: Session[], now: number, { windowHours }: { windowHours: number }): StreamGroup[] {
  const reach = windowHours * HOUR
  return sessions
    .filter(({ status, updatedAt }) => status === 'running' || now - Date.parse(updatedAt) <= reach)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || (a.key < b.key ? -1 : 1))
    .map((session) => toGroup(session, now, reach))
}

function toGroup(session: Session, now: number, reach: number): StreamGroup {
  const { key, agent, status, stale, displayTitle, context, updatedAt } = session
  const activeAt = Date.parse(updatedAt)
  const brightness = (at: number) => {
    const age = Math.max(0, now - at - MINUTE) / Math.max(1, reach - MINUTE)
    return Math.max(DIMMEST, 1 - age * (1 - DIMMEST))
  }

  const others = status === 'ended' ? [] : shownThreads(session.threads ?? [], now).map((thread): WorkloadStream => {
    const { id, kind, label, running, count } = thread
    const at = lastAt(thread, now)
    const falling = kind === 'subagent' ? running : now - at <= MINUTE
    return {
      id: `${kind}:${id}`,
      kind,
      label: count !== undefined && (kind === 'tools' || kind === 'files') ? `${label} ${count}` : label,
      speed: stale ? SLOWEST : falling ? 1 : 0.1,
      length: Math.min(1, 0.15 + Math.log10((count ?? 0) + 1) / 3),
      brightness: brightness(at),
      link: kind === 'skill' ? { to: 'skill', name: label, agent }
        : { to: 'session', key, anchor: kind === 'subagent' ? `session-subagent-${id}` : `session-${kind}` },
    }
  })

  const used = contextShare(context)
  const main: WorkloadStream = {
    id: 'main',
    kind: 'main',
    label: displayTitle,
    speed: stale ? SLOWEST : SPEED[status],
    length: used ? 0.15 + 0.85 * Math.min(1, used.share) : 0.3,
    brightness: Math.max(brightness(activeAt), ...others.map((stream) => stream.brightness)),
    link: { to: 'session', key },
  }
  const about = aboutSession(session).slice(0, Math.max(0, FEWEST - 1 - others.length)).map(([id, label], i): WorkloadStream => ({
    id: `about:${id}`, kind: 'about', label, speed: main.speed, length: 0.35 + i * 0.2, brightness: brightness(activeAt), link: main.link,
  }))
  return { key, agent, status, stale, activeAt, streams: [main, ...others, ...about] }
}

/** What there is to say about a session besides what it's doing, most telling first. */
function aboutSession({ repository, cwd, branch, models, promptCount, status }: Session): [string, string][] {
  const facts: [string, string | undefined][] = [
    ['project', repository || cwd?.split(/[\\/]/).filter(Boolean).at(-1)],
    ['branch', branch],
    ['model', models[0]],
    ['prompts', promptCount ? `${promptCount} ${promptCount === 1 ? 'prompt' : 'prompts'}` : undefined],
    ['status', status],
  ]
  return facts.filter((fact): fact is [string, string] => Boolean(fact[1]))
}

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

/** Where a stream leads. Until there is a SKILLS screen, a skill leads to its place in the session. */
export const sessionLink = (group: StreamGroup, stream: WorkloadStream): SessionLink =>
  (stream.link.to === 'session' ? { key: stream.link.key, anchor: stream.link.anchor } : { key: group.key, anchor: 'session-skills' })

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
