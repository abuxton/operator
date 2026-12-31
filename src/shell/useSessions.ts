import { useEffect, useState } from 'react'
import type { Session } from '../../core/merge'

/** Every agent's sessions as they are now, latest activity first, or null until the first answer. */
export function useSessions(): Session[] | null {
  const [sessions, setSessions] = useState<Session[] | null>(null)
  useEffect(() => {
    let latest = 0
    let open = true
    const load = () => {
      const mine = ++latest
      // Answers can arrive out of order. Only the newest counts.
      void window.operator.sessions.list().then((list) => { if (open && mine === latest) setSessions(list) }, console.error)
    }
    load()
    const stop = window.operator.on('sessions.changed', load)
    return () => { open = false; stop() }
  }, [])
  return sessions
}
