import { useCallback, useEffect, useRef, useState } from 'react'
import { createStartup, CYCLE_MS, SETTLE_MS, type RainLayout, type Startup } from '../../core/rain-startup'
import { useSettings } from '../shell/settings-context'
import { useLook } from '../theme/look'
import { onFrame } from './loop'

/**
 * Plays the home screen's opening while `playing`. `layout` is what to show meanwhile, or null when it isn't playing.
 * It runs on the same clock as the rain, so it waits while the window is hidden.
 */
export function useStartup({ playing, ready, held, onDone }: {
  playing: boolean
  ready: boolean
  held: boolean
  onDone(layout: RainLayout): void
}): { layout: RainLayout | null; skip(layout?: RainLayout): void } {
  const { moving } = useLook()
  const { settings: { keepDownpour } } = useSettings()
  const startup = useRef<Startup | null>(null)
  const [layout, setLayout] = useState<RainLayout | null>(playing ? (moving ? 'downpour' : 'monitors') : null)
  const done = useRef(onDone)
  done.current = onDone

  const look = useCallback(() => {
    const state = startup.current?.state()
    if (!state) return
    setLayout(state.layout)
    if (state.phase !== 'done') return
    startup.current = null
    setLayout(null)
    done.current(state.layout)
  }, [])

  useEffect(() => {
    if (!playing) return
    startup.current = createStartup({ cycleMs: CYCLE_MS, settleMs: SETTLE_MS, keepDownpour, reducedMotion: !moving })
    look()
    if (!moving) return
    return onFrame((dt) => { startup.current?.tick(dt); look() })
  }, [playing, moving, keepDownpour, look])
  useEffect(() => { if (ready) startup.current?.dataReady() })
  useEffect(() => { startup.current?.hold(held) }, [held])

  const skip = useCallback((chosen?: RainLayout) => { startup.current?.skip(chosen); look() }, [look])
  return { layout, skip }
}
