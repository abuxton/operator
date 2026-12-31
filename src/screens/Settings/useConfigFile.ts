import { useEffect, useState } from 'react'
import type { ConfigFileStatus } from '../../../core/api'

/** The person's config.json as it is now, or null until it is known. */
export function useConfigFile(): ConfigFileStatus | null {
  const [status, setStatus] = useState<ConfigFileStatus | null>(null)
  useEffect(() => {
    let open = true
    const load = () => void window.operator.config.status().then((next) => { if (open) setStatus(next) }, console.error)
    load()
    const stop = window.operator.on('config.changed', load)
    return () => { open = false; stop() }
  }, [])
  return status
}
