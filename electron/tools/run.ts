import { spawn } from 'node:child_process'
import path from 'node:path'

const OUTPUT_LIMIT = 5_000_000
const TIME_LIMIT = 3 * 60_000
const GRACE = 3000

export interface ToolRun {
  /** Its whole path. */
  program: string
  args: string[]
  cwd: string
  env?: Record<string, string>
  timeoutMs?: number
  /** How long it gets to stop by itself. For tests. */
  graceMs?: number
  signal?: AbortSignal
}
export interface ToolResult { code: number | null; stdout: string; stderr: string }

/** It couldn't be started, or it was ended before it was done. What it did by then may be half of it. */
export class ToolError extends Error {
  constructor(readonly kind: 'start' | 'time' | 'stopped' | 'output', message: string) { super(message) }
}

/** What npm and Electron set for Operator itself, which would change what the program does. */
const OURS = /^(?:npm_|ELECTRON_|VITE_|INIT_CWD$|NODE_OPTIONS$|NODE_ENV$)/i

export function toolEnv(program: string, own: NodeJS.ProcessEnv, extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env = Object.fromEntries(Object.entries(own).filter(([name]) => !OURS.test(name)))
  // Windows calls it Path.
  const key = Object.keys(env).find((name) => name.toUpperCase() === 'PATH') ?? 'PATH'
  // npx starts `node` by its name, and an app that was opened from the Dock doesn't have it in its PATH.
  return { ...env, [key]: [path.dirname(program), env[key]].filter(Boolean).join(path.delimiter), GIT_TERMINAL_PROMPT: '0', ...extra }
}

/** Runs a program without a shell, and waits until it and all it started have ended. Any exit code is an answer. */
export function runTool({ program, args, cwd, env, timeoutMs = TIME_LIMIT, graceMs = GRACE, signal }: ToolRun): Promise<ToolResult> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new ToolError('stopped', 'Stopped'))
    // In a group of its own, so that what it starts can be ended with it.
    const group = process.platform !== 'win32'
    const child = spawn(program, args, { cwd, env: toolEnv(program, process.env, env), stdio: ['ignore', 'pipe', 'pipe'], detached: group, windowsHide: true })
    const out = { stdout: [] as Buffer[], stderr: [] as Buffer[] }
    let size = 0
    let ended: ToolError | undefined
    let force: NodeJS.Timeout | undefined

    const kill = (how: NodeJS.Signals) => {
      try {
        if (group && child.pid) process.kill(-child.pid, how)
        else child.kill(how)
      } catch { /* It has ended already. */ }
    }
    const end = (error: ToolError) => {
      if (ended) return
      ended = error
      kill('SIGTERM')
      force = setTimeout(() => {
        kill('SIGKILL')
        // A helper that left the group, such as one that keeps a connection open, can hold on to the output. It must not hold us too.
        force = setTimeout(() => {
          for (const stream of [child.stdout, child.stderr]) stream.destroy()
          done()
          reject(error)
        }, graceMs)
      }, graceMs)
    }
    const stop = () => end(new ToolError('stopped', 'Stopped'))
    const limit = setTimeout(() => end(new ToolError('time', `${path.basename(program)} took longer than ${Math.round(timeoutMs / 1000)} seconds`)), timeoutMs)
    signal?.addEventListener('abort', stop)
    const done = () => {
      clearTimeout(limit)
      clearTimeout(force)
      signal?.removeEventListener('abort', stop)
    }

    for (const name of ['stdout', 'stderr'] as const) {
      child[name].on('data', (chunk: Buffer) => {
        size += chunk.length
        if (size > OUTPUT_LIMIT) end(new ToolError('output', `${path.basename(program)} said more than Operator reads`))
        else out[name].push(chunk)
      })
    }
    child.on('error', (error) => { done(); reject(new ToolError('start', error.message)) })
    child.on('close', (code) => {
      done()
      if (ended) reject(ended)
      else resolve({ code, stdout: Buffer.concat(out.stdout).toString(), stderr: Buffer.concat(out.stderr).toString() })
    })
  })
}
