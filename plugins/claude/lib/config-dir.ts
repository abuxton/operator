// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import path from 'node:path'

/** Where Claude Code keeps its data. An app opened from the Dock doesn't see shell variables, so the setting comes first. */
export const claudeDir = ({ setting, env, home }: { setting?: string; env?: string; home: string }): string =>
  [setting, env].find((dir) => dir?.trim()) ?? path.join(home, '.claude')
