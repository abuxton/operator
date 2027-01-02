import { useEffect, useRef } from 'react'
import type { RainView } from '../../core/rain-layout'
import { createSettleTimer } from '../../core/rain-settle'
import { useSettings } from '../shell/settings-context'
import { useLook } from '../theme/look'
import { onFrame } from './loop'
import type { OneFall } from './useOneFall'

/**
 * What the rain shows: what was `chosen`, or else the full page of it, or Monitors when nothing may move.
 * In accessible mode, Downpour is there for its `oneFall`.
 * If the person asked for it, the rain settles into Monitors after a while, unless `waiting`.
 */
export function useRainLayout(chosen: RainView | null, choose: (view: RainView) => void, waiting: boolean, oneFall: OneFall): RainView {
  const { moving } = useLook()
  const { settings: { rainSettles, rainSettleAfter } } = useSettings()
  // Full-page rain is only for where it may fall on.
  const held = chosen === 'full' && !moving ? null : chosen
  const layout = held ?? (moving ? 'full' : oneFall === 'ahead' || oneFall === 'falling' ? 'downpour' : 'monitors')
  const now = useRef({ choose, waiting })
  now.current = { choose, waiting }

  useEffect(() => {
    if (!rainSettles || !moving || layout === 'monitors') return
    const timer = createSettleTimer(rainSettleAfter)
    return onFrame((dt) => { if (timer.tick(dt, now.current.waiting)) now.current.choose('monitors') })
  }, [rainSettles, rainSettleAfter, moving, layout])
  return layout
}
