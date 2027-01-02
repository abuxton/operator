import { useEffect, useRef } from 'react'
import type { RainLayout } from '../../core/rain-layout'
import { createSettleTimer } from '../../core/rain-settle'
import { useSettings } from '../shell/settings-context'
import { useLook } from '../theme/look'
import { onFrame } from './loop'
import type { OneFall } from './useOneFall'

/**
 * The layout to show: the `chosen` one, or else Downpour, or Monitors when nothing may move.
 * In accessible mode, Downpour is there for its `oneFall`.
 * If the person asked for it, Downpour settles into Monitors after a while, unless `waiting`.
 */
export function useRainLayout(chosen: RainLayout | null, choose: (layout: RainLayout) => void, waiting: boolean, oneFall: OneFall): RainLayout {
  const { moving } = useLook()
  const { settings: { rainSettles, rainSettleAfter } } = useSettings()
  const layout = chosen ?? (moving || oneFall === 'ahead' || oneFall === 'falling' ? 'downpour' : 'monitors')
  const now = useRef({ choose, waiting })
  now.current = { choose, waiting }

  useEffect(() => {
    if (!rainSettles || !moving || layout !== 'downpour') return
    const timer = createSettleTimer(rainSettleAfter)
    return onFrame((dt) => { if (timer.tick(dt, now.current.waiting)) now.current.choose('monitors') })
  }, [rainSettles, rainSettleAfter, moving, layout])
  return layout
}
