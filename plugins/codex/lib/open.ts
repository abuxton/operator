import type { Place, Process } from '../../../core/process-watch'

export interface System {
  processes(): Promise<Process[]>
  placeOf(pid: number): Promise<Place>
}

/** A running Codex that somebody uses. Its command isn't kept, because it can hold a prompt. */
export interface OpenCodex { startedAt: number; folder?: string; names?: string }

const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/
/** The program itself. The script that npm puts in front of it starts with `node`, and would count it twice. */
const CODEX = /^(?:\/.*?\/)?codex(?:-[\w-]+)?(?:\s+(.*))?$/
const SERVER = /^(?:-\S+\s+(?:[^-\s]\S*\s+)?)*(?:app-server|mcp-server|exec-server)(?:\s|$)/

/** The running Codexes, and when each background one started. */
export async function findOpen({ processes, placeOf }: System): Promise<{ open: OpenCodex[]; servers: number[] }> {
  const open: Promise<OpenCodex>[] = []
  const servers: number[] = []
  for (const { pid, startedAt, command } of await processes()) {
    const found = CODEX.exec(command)
    if (!found) continue
    const rest = found[1] ?? ''
    if (SERVER.test(rest)) servers.push(Date.parse(startedAt))
    else open.push(placeOf(pid).then(({ folder }) => ({ startedAt: Date.parse(startedAt), folder, names: /^(?:-\S+\s+)*resume\s/.test(rest) ? UUID.exec(rest)?.[0] : undefined })))
  }
  return { open: await Promise.all(open), servers }
}

interface Candidate { id: string; folder?: string; updated: number }

/** The sessions that the running Codexes have open. Each has at most one: the one it was told to resume, or else the one in its folder that was used last. */
export function matchOpen(open: OpenCodex[], sessions: Candidate[]): Set<string> {
  const matched = new Set<string>()
  const newest = [...sessions].sort((a, b) => b.updated - a.updated)
  for (const { startedAt, folder, names } of [...open].sort((a, b) => b.startedAt - a.startedAt)) {
    const own = newest.find(({ id, folder: where, updated }) => !matched.has(id) && folder !== undefined && where === folder && updated >= startedAt)
      ?? newest.find(({ id }) => id === names)
    if (own) matched.add(own.id)
  }
  return matched
}
