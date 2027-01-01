import { useEffect, useState } from 'react'
import type { OtherAgent } from '../../core/support'

/** The agents without a plugin, or null until they are known. Looks for them again each time a screen opens. */
export function useOthers(): OtherAgent[] | null {
  const [others, setOthers] = useState<OtherAgent[] | null>(null)
  useEffect(() => {
    let open = true
    window.operator.plugins.others().then((list) => { if (open) setOthers(list) }, console.error)
    return () => { open = false }
  }, [])
  return others
}
