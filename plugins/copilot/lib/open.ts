import fs from 'node:fs'
import path from 'node:path'
import { computerStarted, isPidAlive } from '../../../core/session-files'

/** Whether some app has the session open now. While one does, Copilot keeps `inuse.<pid>.lock` in the session's folder. */
export async function isOpen(sessionDir: string): Promise<boolean> {
  const names = await fs.promises.readdir(sessionDir).catch(() => [])
  const started = computerStarted()
  for (const name of names) {
    const pid = /^inuse\.(\d+)\.lock$/.exec(name)?.[1]
    if (!pid || !isPidAlive(Number(pid))) continue
    const lock = await fs.promises.stat(path.join(sessionDir, name)).catch(() => null)
    if (lock && lock.mtimeMs >= started) return true
  }
  return false
}
