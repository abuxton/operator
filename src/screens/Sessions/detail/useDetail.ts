import { useEffect, useState } from 'react'
import type { SessionDetail } from '../../../../core/contract'

interface Loaded { key: string; detail: SessionDetail | null; error?: string }

/**
 * A session's detail, read again when `version` changes. Null until this session's own has
 * arrived. What was read before stays when reading it again fails.
 */
export function useDetail(key: string, version: string): Loaded | null {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  useEffect(() => {
    let wanted = true
    window.operator.sessions.detail(key).then(
      (detail) => { if (wanted) setLoaded({ key, detail }) },
      (error: Error) => { if (wanted) setLoaded((now) => (now?.key === key && now.detail ? now : { key, detail: null, error: error.message.replace(/^Error invoking remote method '[^']*': (Error: )?/, '') })) },
    )
    return () => { wanted = false }
  }, [key, version])
  return loaded?.key === key ? loaded : null
}
