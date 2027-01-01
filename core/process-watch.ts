import { execFile } from 'node:child_process'

/** A running program. `command` can hold what the person typed, so never store, log or show it. */
export interface Process { pid: number; startedAt: string; terminal: boolean; command: string }

/** Where a process runs. What couldn't be found out is left undefined. */
export interface Place {
  folder?: string
  /** Whether it both reads from a terminal and writes to one, as a chat does and a pipe doesn't. */
  atTerminal?: boolean
}

/** What is added to a process that is remembered. */
export interface Seen { lastSeenAt: string; ended: boolean }

const TIMEOUT = 5000
/** Linux works out the start from the clock, and can be a second or so off between two looks. */
const SAME_START = 5000
const SEEN_EVERY = 60_000

/** From `ps -o pid=,tty=,lstart=,command=`, with English dates in UTC. */
export function parseProcesses(output: string): Process[] {
  return output.split('\n').flatMap((line) => {
    const [, pid, tty, start, command] = /^\s*(\d+)\s+(\S+)\s+(\w{3}\s+\w{3}\s+\d+\s+[\d:]{8}\s+\d{4})\s+(.+?)\s*$/.exec(line) ?? []
    const at = Date.parse(`${start} UTC`)
    return pid && !Number.isNaN(at)
      ? [{ pid: Number(pid), startedAt: new Date(at).toISOString(), terminal: !tty.startsWith('?'), command }]
      : []
  })
}

/** From `lsof -Ffn` for one process: each `f` line names an open file, and the `n` line after it says where it is. */
export function parsePlace(output: string): Place {
  const names = new Map<string, string>()
  let file = ''
  for (const line of output.split('\n')) {
    if (line[0] === 'f') file = line.slice(1)
    if (line[0] === 'n') names.set(file, line.slice(1))
  }
  const ends = [names.get('0'), names.get('1')]
  return {
    folder: names.get('cwd'),
    atTerminal: ends.includes(undefined) ? undefined : ends.every((name) => /^\/dev\/(tty|pts\/)/.test(name!)),
  }
}

/** The person's own processes. Throws when they can't be listed. macOS and Linux only. */
export async function readProcesses(): Promise<Process[]> {
  const { error, output } = await run('ps', ['-xww', '-o', 'pid=,tty=,lstart=,command='], { LC_ALL: 'C', TZ: 'UTC' })
  const found = parseProcesses(output)
  // There is always at least this one. The error's own text isn't passed on, because it could quote a command.
  if (error || !found.length) throw new Error("Operator couldn't list the running programs.")
  return found
}

/** Where a process runs. It can have gone, or not be ours to ask about, and then nothing is known. */
export async function placeOf(pid: number): Promise<Place> {
  // It also fails when only some of these are there, and still says what it found. In the C locale it would spell out é.
  const { output } = await run('lsof', ['-w', '-a', '-p', String(pid), '-d', 'cwd,0,1', '-Ffn'], { LC_ALL: process.platform === 'darwin' ? 'en_US.UTF-8' : 'C.UTF-8' })
  return parsePlace(output)
}

const run = (program: string, args: string[], env: Record<string, string>) =>
  new Promise<{ error: boolean; output: string }>((resolve) => {
    execFile(program, args, { env: { ...process.env, ...env }, timeout: TIMEOUT, killSignal: 'SIGKILL', maxBuffer: 1 << 26 },
      (error, output) => resolve({ error: error !== null, output }))
  })

type Started = Pick<Process, 'pid' | 'startedAt'>

export const isSame = (a: Started, b: Started): boolean =>
  a.pid === b.pid && Math.abs(Date.parse(a.startedAt) - Date.parse(b.startedAt)) <= SAME_START

/** What was seen before, brought up to date, and then what is new. One that has gone stays, as ended. */
export function trackProcesses<T extends Started>(previous: (T & Seen)[], now: T[], at: string): (T & Seen)[] {
  const known = previous.map((before) => {
    if (before.ended) return before
    if (!now.some((process) => isSame(process, before))) return { ...before, ended: true }
    return Date.parse(at) - Date.parse(before.lastSeenAt) >= SEEN_EVERY ? { ...before, lastSeenAt: at } : before
  })
  const added = now.filter((process) => !previous.some((before) => isSame(process, before)))
  return [...known, ...added.map((process) => ({ ...process, lastSeenAt: at, ended: false }))]
}
