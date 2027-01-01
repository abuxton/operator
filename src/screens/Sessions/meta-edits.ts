import type { ActionResult } from '../../../core/contract'
import type { SessionMeta } from '../../../core/merge'
import { reasonOf } from '../../shell/reason'

const SAVE_AFTER_MS = 500

/** What the person changed that the session list doesn't show yet, and why the last save failed. */
export interface Edit { patch: Partial<SessionMeta>; error?: string }

export type MetaEdits = ReturnType<typeof createMetaEdits>

/**
 * Keeps changes to sessions' tags, notes, pins and names while they are saved, so that a second change builds on the
 * first and no typed word is lost. Lives outside the screen, which may close before a save has finished.
 */
export function createMetaEdits(save: (key: string, patch: Partial<SessionMeta>) => Promise<ActionResult>) {
  const edits = new Map<string, Edit>()
  const typing = new Map<string, { notes: string; timer: ReturnType<typeof setTimeout> }>()
  const saving = new Map<string, number>()
  const listeners = new Set<() => void>()

  function put(key: string, edit: Edit): void {
    if (Object.keys(edit.patch).length || edit.error) edits.set(key, edit)
    else edits.delete(key)
    listeners.forEach((listener) => listener())
  }
  const patchOf = (key: string) => edits.get(key)?.patch ?? {}
  const without = (patch: Partial<SessionMeta>, drop: (field: keyof SessionMeta) => boolean) =>
    Object.fromEntries(Object.entries(patch).filter(([field]) => !drop(field as keyof SessionMeta))) as Partial<SessionMeta>

  async function send(key: string, patch: Partial<SessionMeta>): Promise<void> {
    saving.set(key, (saving.get(key) ?? 0) + 1)
    const result = await save(key, patch).catch((error): ActionResult => ({ ok: false, error: reasonOf(error) }))
    saving.set(key, saving.get(key)! - 1)
    // Notes stay as typed, so the words can still be copied or saved with the next one.
    if (result.ok) put(key, { ...edits.get(key), patch: patchOf(key) })
    else put(key, { patch: without(patchOf(key), (field) => field !== 'notes' && patchOf(key)[field] === patch[field] && field in patch), error: result.error })
  }

  function flush(key: string): void {
    const waiting = typing.get(key)
    if (!waiting) return
    clearTimeout(waiting.timer)
    typing.delete(key)
    void send(key, { notes: waiting.notes })
  }

  return {
    get: (key: string) => edits.get(key),
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    /** Saves now. */
    change(key: string, patch: Partial<SessionMeta>): void {
      put(key, { patch: { ...patchOf(key), ...patch } })
      void send(key, patch)
    },
    /** Saves once typing stops. */
    type(key: string, notes: string): void {
      clearTimeout(typing.get(key)?.timer)
      typing.set(key, { notes, timer: setTimeout(() => flush(key), SAVE_AFTER_MS) })
      put(key, { patch: { ...patchOf(key), notes } })
    },
    /** Saves what was typed without waiting any longer. */
    flush,
    /** Drops everything of one agent's sessions, or of all, once the person has had it deleted. */
    forget(agent?: string): void {
      const isOne = (key: string) => !agent || key.startsWith(`${agent}:`)
      for (const [key, { timer }] of typing) {
        if (!isOne(key)) continue
        clearTimeout(timer)
        typing.delete(key)
      }
      for (const key of [...edits.keys()].filter(isOne)) put(key, { patch: {} })
    },
    /** Forgets the changes that the session list now has. */
    settle(key: string, meta: SessionMeta): void {
      const edit = edits.get(key)
      if (!edit || typing.has(key) || saving.get(key)) return
      // An empty name is saved as none.
      const same = (field: keyof SessionMeta) => JSON.stringify(edit.patch[field] || null) === JSON.stringify(meta[field] || null)
      const patch = without(edit.patch, same)
      if (Object.keys(patch).length < Object.keys(edit.patch).length) put(key, { ...edit, patch })
    },
  }
}
