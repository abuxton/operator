import type { Session } from './merge'
import { isCalled } from './skills'

/** An empty string means any. */
export interface SessionFilter {
  text: string
  agent: string
  platform: string
  status: Session['status'] | ''
  kind: Session['kind'] | ''
  /** Any of these. None means any session. */
  tags: string[]
  /** Those that used this skill of this agent. Null means any session. */
  skill: { agent: string; name: string; pluginName?: string } | null
  /** The archived sessions instead of the others. */
  archived: boolean
}

export const NO_FILTER: SessionFilter = { text: '', agent: '', platform: '', status: '', kind: '', tags: [], skill: null, archived: false }

/** The person's own, and those of its folder. */
const allTags = ({ meta, folderTags }: Session) => [...meta.tags, ...folderTags]

/** Every word of the text must be somewhere in what the person can see or remember of the session. */
export function filterSessions(sessions: Session[], { text, agent, platform, status, kind, tags, skill, archived }: SessionFilter): Session[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  const wanted = new Set(tags.map((tag) => tag.toLowerCase()))
  return sessions.filter((session) => {
    if (session.archived !== archived) return false
    if (agent && session.agent !== agent) return false
    if (platform && !session.platforms.includes(platform)) return false
    if (status && session.status !== status) return false
    if (kind && session.kind !== kind) return false
    if (wanted.size && !allTags(session).some((tag) => wanted.has(tag.toLowerCase()))) return false
    if (skill && !(session.agent === skill.agent && session.threads?.some(({ kind, label }) => kind === 'skill' && isCalled(skill, label)))) return false
    if (!words.length) return true
    const { displayTitle, lastPrompt, repository, cwd, branch } = session
    const seen = [displayTitle, lastPrompt, repository, cwd, branch, ...allTags(session)].join('\n').toLowerCase()
    return words.every((word) => seen.includes(word))
  })
}

/** Pinned sessions, then running ones, then the rest. */
export const pinnedFirst = (sessions: Session[]): Session[] =>
  [...sessions].sort((a, b) => Number(b.meta.pinned) - Number(a.meta.pinned) || Number(b.status === 'running') - Number(a.status === 'running'))

/** Every tag in use, the most used first. Tags that differ only in case are one. */
export function tagsOf(sessions: Session[]): string[] {
  const found = new Map<string, { tag: string; count: number }>()
  for (const tag of sessions.flatMap(allTags)) {
    const { count } = found.get(tag.toLowerCase()) ?? { count: 0 }
    found.set(tag.toLowerCase(), { tag: found.get(tag.toLowerCase())?.tag ?? tag, count: count + 1 })
  }
  return [...found.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag)).map(({ tag }) => tag)
}
