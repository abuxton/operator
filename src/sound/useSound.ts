import { createContext, useEffect, useLayoutEffect, useState } from 'react'
import { shownIn, type Settings } from '../../core/settings'
import { isResting } from '../rain/loop'
import { createPlayer, gainOf, type Player } from './player'

/** Plays Operator's sounds. Only the main window provides it, so that walls are silent. */
export const SoundContext = createContext<Omit<Player, 'setVolume'>>({ play: () => {}, stop: () => {}, playing: null })

/** The player for this window. It follows the settings, and is silent while nobody can see the window. */
export function useSound(settings: Settings, accessible: boolean): Player {
  const volume = gainOf(shownIn(settings, accessible))
  const [player] = useState(() => createPlayer({ volume, quiet: () => document.hidden || isResting() }))
  // Before the screens inside play anything.
  useLayoutEffect(() => player.setVolume(volume), [player, volume])
  useEffect(() => {
    const onChange = () => { if (document.hidden) player.stop() }
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [player])
  return player
}
