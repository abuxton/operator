import { useEffect, useSyncExternalStore } from 'react'
import type { Session, SessionMeta } from '../../../core/merge'
import { createMetaEdits } from './meta-edits'

const edits = createMetaEdits((key, patch) => window.operator.sessions.setMeta(key, patch))

/** Drops what the window still holds of one agent's sessions, or of all, once it is deleted. */
export const forgetEdits = (agent?: string) => edits.forget(agent)

/** The person's own tags, notes, pin and name for a session, with what they are changing now. */
export function useMeta({ key, meta }: Session) {
  const edit = useSyncExternalStore(edits.subscribe, () => edits.get(key))
  useEffect(() => edits.settle(key, meta), [key, meta, edit])
  // A note that is still being typed is saved on leaving the session, and on closing the window.
  useEffect(() => {
    const flush = () => edits.flush(key)
    window.addEventListener('beforeunload', flush)
    return () => { window.removeEventListener('beforeunload', flush); flush() }
  }, [key])
  return {
    meta: { ...meta, ...edit?.patch },
    error: edit?.error,
    change: (patch: Partial<SessionMeta>) => edits.change(key, patch),
    type: (notes: string) => edits.type(key, notes),
  }
}
