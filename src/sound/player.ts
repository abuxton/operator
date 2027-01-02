import type { Settings } from '../../core/settings'
import { LASTS, limiter, RECIPES, type SoundName, type SoundOptions } from './recipes'

/** What to multiply by for the volume that the person set. The curve makes equal steps of the slider sound equal. */
export const gainOf = ({ sound, volume }: Pick<Settings, 'sound' | 'volume'>): number => (sound ? (volume / 100) ** 1.6 : 0)

export type Play = <Name extends SoundName>(name: Name, ...options: SoundOptions[Name] extends undefined ? [] : [SoundOptions[Name]]) => void

export interface Player {
  play: Play
  stop(): void
  /** 0 to 1. 0 also ends what plays. */
  setVolume(gain: number): void
  readonly playing: SoundName | null
}

/** Long enough not to click, and short enough to feel like at once. */
const FADE_MS = 60

/** Plays one sound at a time, and lets the computer's audio rest in between. */
export function createPlayer({ create = () => new AudioContext(), volume, quiet }: {
  create?(): AudioContext
  volume: number
  /** Whether nobody can see the window now. */
  quiet(): boolean
}): Player {
  let audio: { ctx: AudioContext; limited: AudioNode; level: GainNode } | null = null
  let current: { name: SoundName; bus: GainNode } | null = null
  let rest: ReturnType<typeof setTimeout> | undefined
  let said = false
  const failed = (error: unknown) => {
    if (!said) console.error('There is no sound:', error)
    said = true
  }

  const open = () => {
    if (audio) return audio
    const began = performance.now()
    const ctx = create()
    const note = (window as unknown as { measured: Record<string, number> }).measured = { began, made: performance.now() - began }
    ctx.addEventListener('statechange', () => { note[ctx.state] ??= performance.now() - began })
    const limited = limiter(ctx)
    const level = ctx.createGain()
    limited.connect(level).connect(ctx.destination)
    return (audio = { ctx, limited, level })
  }

  /** A context that runs keeps the audio device, and some of the processor, busy even in silence. */
  const restAfter = (ms: number) => {
    clearTimeout(rest)
    rest = setTimeout(() => {
      current?.bus.disconnect()
      current = null
      audio?.ctx.suspend().catch(failed)
    }, ms)
  }

  const end = () => {
    if (!audio || !current) return
    const { bus } = current
    const now = audio.ctx.currentTime
    bus.gain.setValueAtTime(1, now)
    bus.gain.linearRampToValueAtTime(0, now + FADE_MS / 1000)
    setTimeout(() => bus.disconnect(), FADE_MS + 20)
    current = null
    restAfter(FADE_MS + 20)
  }

  return {
    play(name, ...[options]) {
      if (!volume || quiet()) return
      try {
        end()
        const { ctx, limited, level } = open()
        level.gain.value = volume
        ctx.resume().catch(failed)
        const bus = ctx.createGain()
        bus.connect(limited)
        current = { name, bus }
        RECIPES[name](ctx, bus, ctx.currentTime + 0.03, options as never)
        restAfter((LASTS[name](options as never) + 0.1) * 1000)
      } catch (error) {
        current = null
        failed(error)
      }
    },
    stop: end,
    setVolume(next) {
      volume = next
      if (audio && next) audio.level.gain.value = next
      if (!next) end()
    },
    get playing() { return current?.name ?? null },
  }
}
