// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import fs from 'node:fs'
import path from 'node:path'
import type { SessionRecord } from '../../../core/contract'
import { computerStarted } from '../../../core/session-files'

type Turn = SessionRecord['turn']
/** Claude Code's own words for how an open session stands (seen in 2.1.352). Its documentation doesn't list them, so any other word counts as not known. */
const TURNS = new Map<unknown, Turn>([['busy', 'working'], ['shell', 'working'], ['waiting', 'waiting'], ['idle', 'ready']])
/** It also waits while a menu is open, which can be for days and isn't a question. */
const DIALOG = 'dialog open'

/**
 * The sessions Claude Code reports as running, and whose turn it is in each: ~/.claude/sessions/<pid>.json files whose
 * pid is alive. Only `pid`, `sessionId`, `status` and `waitingFor` are read. Versions before 2.1.119 have no `status`.
 * Null when the folder can't be read, so nothing is known about what runs.
 */
export async function liveClaudeSessions(sessionsDir: string, isAlive: (pid: number) => boolean): Promise<Map<string, Turn> | null> {
  const live = new Map<string, Turn>()
  let names: string[]
  try {
    names = (await fs.promises.readdir(sessionsDir)).filter((n) => n.endsWith('.json'))
  } catch {
    return null
  }
  const started = computerStarted()
  for (const name of names) {
    try {
      const file = path.join(sessionsDir, name)
      if ((await fs.promises.stat(file)).mtimeMs < started) continue
      const d = JSON.parse(await fs.promises.readFile(file, 'utf-8'))
      if (typeof d?.sessionId === 'string' && typeof d?.pid === 'number' && isAlive(d.pid)) live.set(d.sessionId, d.waitingFor === DIALOG ? undefined : TURNS.get(d.status))
    } catch { /* corrupt or unreadable — ignore */ }
  }
  return live
}

/** A file's size and time of last change. */
export interface Fingerprint { size: number; mtimeMs: number }

/** Null when the file is gone. */
export async function fileFingerprint(file: string): Promise<Fingerprint | null> {
  try {
    const { size, mtimeMs } = await fs.promises.stat(file)
    return { size, mtimeMs }
  } catch {
    return null
  }
}
