import type { OpenProgram } from '../../../core/open-programs'
import type { Place, Process } from '../../../core/process-watch'

export interface System {
  processes(): Promise<Process[]>
  placeOf(pid: number): Promise<Place>
}

const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/
/** The program itself. The script that npm puts in front of it starts with `node`, and would count it twice. A path with a space isn't taken, because it looks the same as another program that was given Codex's path. */
const CODEX = /^(?:\/\S*\/)?codex(?:-[\w-]+)?(?:\s+(.*))?$/
const SERVER = /^(?:-\S+\s+(?:[^-\s]\S*\s+)?)*(?:app-server|mcp-server|exec-server)(?:\s|$)/

/** The running Codexes, and when each background one started. */
export async function findOpen({ processes, placeOf }: System): Promise<{ open: OpenProgram[]; servers: number[] }> {
  const open: Promise<OpenProgram>[] = []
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
