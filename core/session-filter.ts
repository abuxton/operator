import type { Session } from './merge'

/** An empty string means any. */
export interface SessionFilter {
  text: string
  agent: string
  platform: string
  status: Session['status'] | ''
  kind: Session['kind'] | ''
}

export const NO_FILTER: SessionFilter = { text: '', agent: '', platform: '', status: '', kind: '' }

/** Every word of the text must be somewhere in what the person can see or remember of the session. */
export function filterSessions(sessions: Session[], { text, agent, platform, status, kind }: SessionFilter): Session[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  return sessions.filter((session) => {
    if (agent && session.agent !== agent) return false
    if (platform && !session.platforms.includes(platform)) return false
    if (status && session.status !== status) return false
    if (kind && session.kind !== kind) return false
    if (!words.length) return true
    const { displayTitle, lastPrompt, repository, cwd, branch, meta } = session
    const seen = [displayTitle, lastPrompt, repository, cwd, branch, ...meta.tags].join('\n').toLowerCase()
    return words.every((word) => seen.includes(word))
  })
}

export const runningFirst = (sessions: Session[]): Session[] =>
  [...sessions].sort((a, b) => Number(b.status === 'running') - Number(a.status === 'running'))
