import { useEffect, useState } from 'react'
import type { History } from '../../core/history'

/** What Operator remembers of sessions that are gone from disk, or null until the first answer. */
export function useHistory(): History | null {
  const [history, setHistory] = useState<History | null>(null)
  useEffect(() => {
    let latest = 0
    let open = true
    const load = () => {
      const mine = ++latest
      window.operator.history.get().then((next) => {
        // The same object while nothing changed, so the sums aren't done again after every scan.
        if (open && mine === latest) setHistory((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next))
      }, console.error)
    }
    load()
    // Which sessions are gone also depends on which platforms have answered.
    const stops = [window.operator.on('sessions.changed', load), window.operator.on('plugins.changed', load)]
    return () => { open = false; stops.forEach((stop) => stop()) }
  }, [])
  return history
}
