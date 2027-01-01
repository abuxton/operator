import { z } from 'zod'

/** The form seen with macOS 27.3. Keys that aren't named are ignored, and so is any entry that isn't a prompt. */
const saved = z.object({
  modelName: z.string().optional(),
  transcript: z.object({ transcript: z.object({ entries: z.array(z.unknown()) }) }),
})
const prompt = z.object({ role: z.literal('user'), contents: z.array(z.unknown()) })
const words = z.object({ type: z.literal('text'), text: z.string() })

export interface SavedChat { model?: string; prompts: string[] }

/** What a saved chat's file says. Undefined when it is half written or has another form. */
export function parseChat(text: string): SavedChat | undefined {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return undefined }
  const { data } = saved.safeParse(raw)
  if (!data) return undefined
  const prompts = data.transcript.transcript.entries.flatMap((entry) => {
    const found = prompt.safeParse(entry).data
    return found ? [found.contents.flatMap((part) => words.safeParse(part).data?.text ?? []).join('\n')] : []
  })
  return { model: data.modelName || undefined, prompts }
}
