import { z } from 'zod'
import type { SessionMeta } from './merge'

export const LIMITS = { tag: 50, tags: 30, title: 1000, notes: 100_000 }

/** The shape of a change. `cleanMeta` then checks the limits, so that the person gets a reason in words. */
export const metaPatch = z.strictObject({
  tags: z.array(z.string()),
  notes: z.string(),
  pinned: z.boolean(),
  title: z.string(),
}).partial()

const number = (value: number) => value.toLocaleString('en')
const oneLine = (text: string) => text.replace(/[\s\p{Cc}]+/gu, ' ').trim()

/** A change as it will be saved. An empty title means the original one. Throws, in words, when it is over a limit. */
export function cleanMeta({ tags, notes, pinned, title }: Partial<SessionMeta>): Partial<SessionMeta> {
  const patch: Partial<SessionMeta> = {}
  if (tags) {
    const byName = new Map<string, string>()
    for (const tag of tags.map(oneLine)) if (tag && !byName.has(tag.toLowerCase())) byName.set(tag.toLowerCase(), tag)
    patch.tags = [...byName.values()]
    if (patch.tags.some((tag) => tag.length > LIMITS.tag)) throw new Error(`a tag can have ${LIMITS.tag} characters.`)
    if (patch.tags.length > LIMITS.tags) throw new Error(`a session can have ${LIMITS.tags} tags.`)
  }
  if (notes !== undefined) {
    if (notes.length > LIMITS.notes) throw new Error(`notes can have ${number(LIMITS.notes)} characters.`)
    patch.notes = notes
  }
  if (pinned !== undefined) patch.pinned = pinned
  if (title !== undefined) {
    patch.title = oneLine(title) || undefined
    if (oneLine(title).length > LIMITS.title) throw new Error(`a name can have ${number(LIMITS.title)} characters.`)
  }
  return patch
}

/** The tags with what someone typed added: one tag, or several with commas between them. */
export const addTags = (tags: string[], typed: string): string[] => cleanMeta({ tags: [...tags, ...typed.split(',')] }).tags!
