import { useEffect, useState } from 'react'
import { GLIDE_MS, ONE_FALL_MS } from '../../core/rain-settle'
import { useLook } from '../theme/look'

/** `ahead` until there is something to fall, and `landing` while the sessions glide to Monitors. */
export type OneFall = 'ahead' | 'falling' | 'landing' | 'still'

/**
 * In accessible mode the rain falls once when it opens, and again in each new `round`. Then it stands still.
 * Counted by the clock and not in frames, so a slow computer doesn't make it longer.
 */
export function useOneFall(ready: boolean, round = 0): OneFall {
  const allowed = useLook().oneFall !== null
  const [fall, setFall] = useState<{ phase: OneFall; round: number }>({ phase: allowed ? 'ahead' : 'still', round })
  const phase = !allowed ? 'still' : fall.round === round ? fall.phase : 'ahead'

  useEffect(() => {
    // Accessible mode that comes on over falling rain stops it at once.
    if (!allowed) return setFall({ phase: 'still', round })
    if (phase === 'still' || (phase === 'ahead' && !ready)) return
    if (phase === 'ahead') return setFall({ phase: 'falling', round })
    const next: OneFall = phase === 'falling' ? 'landing' : 'still'
    const timer = setTimeout(() => setFall({ phase: next, round }), phase === 'falling' ? ONE_FALL_MS : GLIDE_MS)
    return () => clearTimeout(timer)
  }, [allowed, ready, phase, round])
  return phase
}
