import type { OpenProgram } from '../../../core/open-programs'
import type { Place, Process } from '../../../core/process-watch'

export interface System {
  processes(): Promise<Process[]>
  placeOf(pid: number): Promise<Place>
}

/** The Pis in a terminal, and when each one of any kind started. Pi takes a name of its own in place of its command, so there is nothing more in it. */
export async function findOpen({ processes, placeOf }: System): Promise<{ open: OpenProgram[]; started: number[] }> {
  const own = (await processes()).filter(({ command }) => /^pi(?:-rpc)?$/.test(command.trim()))
  return {
    open: await Promise.all(own.filter(({ command }) => command.trim() === 'pi').map(async ({ pid, startedAt }) => ({ startedAt: Date.parse(startedAt), folder: (await placeOf(pid)).folder }))),
    started: own.map(({ startedAt }) => Date.parse(startedAt)),
  }
}
