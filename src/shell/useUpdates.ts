import { useEffect, useState } from 'react'
import type { UpdateStatus } from '../../core/api'

/** This copy's version and whether there is a newer one, or null until it is known. */
export function useUpdates(): UpdateStatus | null {
  const [status, setStatus] = useState<UpdateStatus | null>(null)
  useEffect(() => {
    let open = true
    const load = () => void window.operator.updates.status().then((next) => { if (open) setStatus(next) }, console.error)
    load()
    const stop = window.operator.on('updates.changed', load)
    return () => { open = false; stop() }
  }, [])
  return status
}
