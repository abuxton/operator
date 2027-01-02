import { useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { SoundContext } from '../sound/useSound'
import { useLook } from '../theme/look'
import type { Phase, StreamTarget } from './engine'
import { Fall } from './Fall'
import styles from './Rain.module.css'
import { RainStreams } from './RainStreams'
import { RainAgainContext, TargetsContext, type Loaded } from './targets'

const NONE: StreamTarget[] = []

/** Rains over a screen while it loads, then leaves a strip along its top. Give it a new key to load again. `screen` is its place in the sidebar, which picks the note it falls to, unless it is `silent`. */
export function RainLayer({ screen, silent, children }: { screen: number; silent: boolean; children: ReactNode }) {
  const { moving } = useLook()
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [phase, setPhase] = useState<Phase>(moving ? 'falling' : 'settled')
  const targets = loaded?.targets ?? NONE
  const ready = loaded?.ready ?? false
  // With nothing to link to, such as a screen that failed, there is nothing to rain.
  const current = !moving || (ready && !targets.length) ? 'settled' : phase

  // Not ready from the first frame on, because a fall that was ready once goes on to end.
  const again = useCallback(() => {
    setPhase('falling')
    setLoaded((now) => now && { ...now, ready: false })
  }, [])
  // Stays settled if motion is switched on again.
  useEffect(() => { if (current === 'settled') setPhase('settled') }, [current])

  const { play } = useContext(SoundContext)
  const opened = useRef({ sounds: moving && !silent, screen })
  // Only as it opens: reading the sessions again is silent.
  useEffect(() => { if (opened.current.sounds) play('load', { screen: opened.current.screen }) }, [play])

  return (
    <div className={styles.layer} data-rain={current} data-ready={ready}>
      {loaded?.strip && targets.length > 0 && <RainStreams targets={targets} />}
      <div className={styles.screen} data-scroll>
        <TargetsContext.Provider value={setLoaded}>
          <RainAgainContext.Provider value={again}>{children}</RainAgainContext.Provider>
        </TargetsContext.Provider>
      </div>
      {current !== 'settled' && <Fall targets={targets} ready={ready} onPhase={setPhase} />}
    </div>
  )
}
