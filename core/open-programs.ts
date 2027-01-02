/** An agent's program that somebody has open. Its command isn't kept, because it can hold a prompt. */
export interface OpenProgram {
  startedAt: number
  folder?: string
  /** The session that its command names, if it does. */
  names?: string
}

interface Candidate { id: string; folder?: string; updated: number }

/** The sessions that open programs show, for an agent that doesn't record which. Each program has at most one: the one used last in its folder since it began, or else the one that its command names. */
export function matchOpen(open: OpenProgram[], sessions: Candidate[]): Set<string> {
  const matched = new Set<string>()
  const newest = [...sessions].sort((a, b) => b.updated - a.updated)
  for (const { startedAt, folder, names } of [...open].sort((a, b) => b.startedAt - a.startedAt)) {
    const own = newest.find(({ id, folder: where, updated }) => !matched.has(id) && folder !== undefined && where === folder && updated >= startedAt)
      ?? newest.find(({ id }) => id === names)
    if (own) matched.add(own.id)
  }
  return matched
}
