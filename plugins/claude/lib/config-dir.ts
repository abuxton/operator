// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import fs from 'node:fs'
import path from 'node:path'

/** Where Claude Code keeps its data. An app opened from the Dock doesn't see shell variables, so the setting comes first. */
export const claudeDir = ({ setting, env, home }: { setting?: string; env?: string; home: string }): string =>
  [setting, env].find((dir) => dir?.trim()) ?? path.join(home, '.claude')

/** The Claude data folder setting must be an absolute path to an existing folder. */
export async function validateClaudeDir(dir: unknown): Promise<{ ok: true; dir: string } | { ok: false; error: string }> {
  if (typeof dir !== 'string' || !dir.trim()) return { ok: false, error: 'Choose a folder' }
  if (!path.isAbsolute(dir)) return { ok: false, error: 'The folder path must be absolute' }
  try {
    if (!(await fs.promises.stat(dir)).isDirectory()) return { ok: false, error: 'That path is not a folder' }
  } catch {
    return { ok: false, error: 'Folder not found' }
  }
  return { ok: true, dir: path.resolve(dir) }
}
