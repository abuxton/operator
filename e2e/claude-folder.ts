import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

/** One answer of the model, at noon on a local date, or now if that is still to come. */
export interface Turn { day: string; input: number; output: number }

/** The transcript of the nth invented session. */
export const transcriptOf = (dir: string, n: number): string =>
  path.join(dir, 'projects', '-home-dev', `00000000-0000-4000-8000-${String(n).padStart(12, '0')}.jsonl`)

/** Writes a data folder with these sessions, for CLAUDE_CONFIG_DIR. */
export function claudeFolder(dir: string, sessions: { cwd: string; title?: string; turns: Turn[] }[]): string {
  mkdirSync(path.dirname(transcriptOf(dir, 0)), { recursive: true })
  sessions.forEach(({ cwd, title = `Session ${cwd}`, turns }, n) => {
    const lines = turns.flatMap(({ day, input, output }, at) => {
      const timestamp = new Date(Math.min(Date.now(), Date.parse(`${day}T12:00:00`))).toISOString()
      return [
        { type: 'user', timestamp, cwd, message: { content: 'go on' } },
        { type: 'assistant', timestamp, message: { id: `m${at}`, model: 'claude-sonnet-5', usage: { input_tokens: input, output_tokens: output }, content: [] } },
      ]
    })
    writeFileSync(transcriptOf(dir, n), [{ type: 'custom-title', customTitle: title }, ...lines].map((line) => JSON.stringify(line)).join('\n'))
  })
  return dir
}
