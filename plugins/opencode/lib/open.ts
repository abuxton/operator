import type { OpenProgram } from '../../../core/open-programs'
import type { Place, Process } from '../../../core/process-watch'

export interface System {
  processes(): Promise<Process[]>
  placeOf(pid: number): Promise<Place>
}

/** The program itself, and not one that was given its path, such as an editor. */
const OPENCODE = /^(?:\/\S*\/)?\.?opencode2?(?:\s+(.*))?$/
/** What it can be told to do without showing a session in the terminal. */
const OTHER_WORK = /^(?:-\S+\s+(?:[^-\s]\S*\s+)?)*(?:serve|service|web|acp|api|mcp|auth|providers|agent|models|session|stats|export|import|github|pr|db|debug|plugin|device|pair|reload|upgrade|uninstall|completion)(?:\s|$)/
const NAMES = /(?:^|\s)(?:-s|--session)(?:\s+|=)(ses_\w+)/

/** The OpenCodes that show a session in a terminal, and when each one of any kind started. */
export async function findOpen({ processes, placeOf }: System): Promise<{ open: OpenProgram[]; started: number[] }> {
  const open: Promise<OpenProgram>[] = []
  const started: number[] = []
  for (const { pid, startedAt, command } of await processes()) {
    const found = OPENCODE.exec(command)
    if (!found) continue
    const since = Date.parse(startedAt)
    started.push(since)
    const rest = found[1] ?? ''
    if (!OTHER_WORK.test(rest)) open.push(placeOf(pid).then(({ folder }) => ({ startedAt: since, folder, names: NAMES.exec(rest)?.[1] })))
  }
  return { open: await Promise.all(open), started }
}
