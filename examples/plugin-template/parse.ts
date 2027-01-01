import fs from 'node:fs'
import readline from 'node:readline'
import { z } from 'zod'

const at = z.iso.datetime({ offset: true })
/** The lines that matter here. Fields that aren't named are ignored, so a newer agent can add some. */
const line = z.discriminatedUnion('type', [
  z.object({ type: z.literal('start'), at, title: z.string().optional(), cwd: z.string().optional(), version: z.string().optional() }),
  z.object({ type: z.literal('prompt'), at, text: z.string() }),
  z.object({ type: z.literal('reply'), at, model: z.string(), inputTokens: z.number().nonnegative(), outputTokens: z.number().nonnegative() }),
])

export interface ParsedSession {
  title?: string
  cwd?: string
  version?: string
  createdAt: string
  updatedAt: string
  prompts: { text: string; at: string }[]
  models: string[]
  daily: { date: string; inputTokens: number; outputTokens: number }[]
}

/** The day where the person is. */
function localDay(time: string): string {
  const day = new Date(time)
  return [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
}

/** What a session's file says. Undefined when it has no line that we know. */
export async function parseSession(file: string): Promise<ParsedSession | undefined> {
  let session: ParsedSession | undefined
  const input = fs.createReadStream(file, 'utf8')
  // A line at a time, because these files can get very long.
  for await (const text of readline.createInterface({ input, crlfDelay: Infinity })) {
    let raw: unknown
    // The last line can be half written. A kind of line that we don't know is skipped below.
    try { raw = JSON.parse(text) } catch { continue }
    const result = line.safeParse(raw)
    if (!result.success) continue
    const event = result.data

    session ??= { createdAt: event.at, updatedAt: event.at, prompts: [], models: [], daily: [] }
    session.updatedAt = event.at
    if (event.type === 'start') {
      session.title = event.title
      session.cwd = event.cwd
      session.version = event.version
    } else if (event.type === 'prompt') session.prompts.push({ text: event.text, at: event.at })
    else {
      if (!session.models.includes(event.model)) session.models.push(event.model)
      const date = localDay(event.at)
      let day = session.daily.find((each) => each.date === date)
      if (!day) session.daily.push(day = { date, inputTokens: 0, outputTokens: 0 })
      day.inputTokens += event.inputTokens
      day.outputTokens += event.outputTokens
    }
  }
  return session
}
