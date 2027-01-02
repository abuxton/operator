// Operator's own sounds, made from oscillators and noise. Nothing is sampled, and nothing comes from a film.
// Each takes any audio context, so the same code plays live and renders to a file. It imports nothing, so that
// e2e/sound.spec.ts can run it in a page by itself.

export interface SoundOptions {
  /** The line opens, two machines find each other, and it drops into a hum. */
  boot: undefined
  /** Glassy drops fall with the rain, then lock. `screen` is its place in the sidebar, and picks the note. */
  load: { screen: number }
  /** Downpour turns into Monitors: a relay closes for each session that lands. */
  settle: { sessions: number; durationMs: number }
}
export type SoundName = keyof SoundOptions

type Recipe<Options> = (ctx: BaseAudioContext, out: AudioNode, at: number, options: Options) => void

const SILENT = 0.0001

interface Tone { from: number; to?: number; lasts: number; level: number; type?: OscillatorType }

function tone(ctx: BaseAudioContext, out: AudioNode, at: number, { from, to = from, lasts, level, type = 'sine' }: Tone): void {
  const source = ctx.createOscillator()
  const envelope = ctx.createGain()
  source.type = type
  source.frequency.setValueAtTime(from, at)
  source.frequency.exponentialRampToValueAtTime(to, at + lasts)
  envelope.gain.setValueAtTime(0, at)
  envelope.gain.linearRampToValueAtTime(level, at + Math.min(0.008, lasts / 4))
  envelope.gain.exponentialRampToValueAtTime(SILENT, at + lasts)
  source.connect(envelope).connect(out)
  source.start(at)
  source.stop(at + lasts + 0.02)
}

/** Numbers from 0 to 1 that look random but are the same each time, so that a sound is too. */
function repeatable(seed: number): () => number {
  let state = seed
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

interface Hiss { from: number; to: number; lasts: number; level: number; sharpness?: number }

/** Noise through a filter that moves from one pitch to another. */
function hiss(ctx: BaseAudioContext, out: AudioNode, at: number, { from, to, lasts, level, sharpness = 1 }: Hiss): void {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * lasts), ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  const next = repeatable(from)
  for (let i = 0; i < samples.length; i++) samples[i] = next() * 2 - 1
  const source = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const envelope = ctx.createGain()
  source.buffer = buffer
  filter.type = 'bandpass'
  filter.Q.value = sharpness
  filter.frequency.setValueAtTime(from, at)
  filter.frequency.exponentialRampToValueAtTime(to, at + lasts)
  envelope.gain.setValueAtTime(0, at)
  envelope.gain.linearRampToValueAtTime(level, at + lasts * 0.15)
  envelope.gain.exponentialRampToValueAtTime(SILENT, at + lasts)
  source.connect(filter).connect(envelope).connect(out)
  source.start(at)
}

/** What goes in comes out at once, and again a few times, each fainter and duller. */
function echo(ctx: BaseAudioContext, out: AudioNode): AudioNode {
  const entry = ctx.createGain()
  const delay = ctx.createDelay(0.5)
  const again = ctx.createGain()
  const dull = ctx.createBiquadFilter()
  delay.delayTime.value = 0.13
  again.gain.value = 0.32
  dull.type = 'lowpass'
  dull.frequency.value = 2600
  entry.connect(out)
  entry.connect(delay)
  delay.connect(dull).connect(again).connect(delay)
  again.connect(out)
  return entry
}

const boot: Recipe<undefined> = (ctx, out, at) => {
  hiss(ctx, out, at, { from: 1800, to: 300, lasts: 0.05, level: 0.5 })
  tone(ctx, out, at, { from: 55, lasts: 2.1, level: 0.22, type: 'triangle' })
  // Dialling.
  for (let i = 0; i < 7; i++) {
    const pitch = 520 + ((i * 5) % 7) * 95
    tone(ctx, out, at + 0.2 + i * 0.085, { from: pitch, lasts: 0.07, level: 0.1 })
    tone(ctx, out, at + 0.2 + i * 0.085, { from: pitch * 1.62, lasts: 0.07, level: 0.08 })
  }
  // The other end answers.
  tone(ctx, out, at + 0.9, { from: 1180, lasts: 0.24, level: 0.09 })
  tone(ctx, out, at + 1.12, { from: 2050, to: 1960, lasts: 0.2, level: 0.07, type: 'square' })
  hiss(ctx, out, at + 1.3, { from: 1500, to: 2700, lasts: 0.42, level: 0.3, sharpness: 3 })
  tone(ctx, out, at + 1.34, { from: 1420, to: 980, lasts: 0.34, level: 0.05, type: 'sawtooth' })
  // Connected.
  hiss(ctx, out, at + 1.76, { from: 900, to: 200, lasts: 0.04, level: 0.6 })
  tone(ctx, out, at + 1.78, { from: 92, to: 38, lasts: 0.8, level: 0.4 })
}

/** Semitones above the lowest note: one for each screen in the sidebar. */
const NOTES = [0, 3, 5, 7, 10, 12, 14]
const CHORD = [0, 3, 7, 10]
const up = (semitones: number) => 2 ** (semitones / 12)

export const noteOf = (screen: number): number => 196 * up(NOTES[screen % NOTES.length])

const DROPS = 22
/** When the drops lock, which is when the rain has fallen and the screen resolves. */
const LOCK = 0.95

const load: Recipe<{ screen: number }> = (ctx, out, at, { screen }) => {
  const note = noteOf(screen)
  const wet = echo(ctx, out)
  const next = repeatable(screen + 1)
  for (let i = 0; i < DROPS; i++) {
    const fallen = i / DROPS
    const pitch = note * 8 * 2 ** (-fallen * 2.2) * up(CHORD[i % CHORD.length])
    tone(ctx, wet, at + fallen * 0.85 + next() * 0.03, { from: pitch, to: pitch * 0.82, lasts: 0.09, level: 0.055 * (1 - fallen * 0.4), type: i % 3 ? 'sine' : 'triangle' })
  }
  hiss(ctx, out, at, { from: 5200, to: 420, lasts: LOCK, level: 0.16, sharpness: 1.2 })
  hiss(ctx, out, at + LOCK, { from: 1400, to: 500, lasts: 0.03, level: 0.4 })
  tone(ctx, wet, at + LOCK + 0.01, { from: note, lasts: 0.45, level: 0.13, type: 'triangle' })
  tone(ctx, wet, at + LOCK + 0.01, { from: note * 1.5, lasts: 0.4, level: 0.07 })
  tone(ctx, out, at + LOCK, { from: 70, to: 45, lasts: 0.3, level: 0.28 })
}

const MOST_CLACKS = 12

/** When each relay closes, in seconds from the start. The last one is just before the glide ends. */
export function settleClacks({ sessions, durationMs }: SoundOptions['settle']): number[] {
  const count = Math.min(MOST_CLACKS, sessions)
  const [first, last] = [0.35, 0.96].map((part) => (part * durationMs) / 1000)
  return Array.from({ length: count }, (_, i) => first + ((last - first) * (i + 1)) / count)
}

const settle: Recipe<SoundOptions['settle']> = (ctx, out, at, options) => {
  const seconds = options.durationMs / 1000
  tone(ctx, out, at, { from: 60, to: 90, lasts: seconds, level: 0.2, type: 'triangle' })
  hiss(ctx, out, at, { from: 400, to: 2400, lasts: seconds * 0.85, level: 0.12, sharpness: 1.5 })
  settleClacks(options).forEach((after, i) => {
    hiss(ctx, out, at + after, { from: 2200, to: 600, lasts: 0.025, level: 0.45 })
    tone(ctx, out, at + after, { from: 2900 + i * 60, lasts: 0.16, level: 0.022 })
    tone(ctx, out, at + after, { from: 110, to: 62, lasts: 0.09, level: 0.16 })
  })
}

export const RECIPES: { [Name in SoundName]: Recipe<SoundOptions[Name]> } = { boot, load, settle }

/** After how many seconds a sound is over, echo included. */
export const LASTS: { [Name in SoundName]: (options: SoundOptions[Name]) => number } = {
  boot: () => 2.65,
  load: () => 2.3,
  settle: ({ durationMs }) => durationMs / 1000 + 0.3,
}

/** The loudest that Operator gets at full volume: -12 dBFS. */
export const CEILING = 0.25

/** Leaves quiet sound as it is, and bends what is loud so that it never passes the ceiling. */
export function limiter(ctx: BaseAudioContext): AudioNode {
  const shaper = ctx.createWaveShaper()
  shaper.curve = Float32Array.from({ length: 2049 }, (_, i) => CEILING * Math.tanh((i / 1024 - 1) / CEILING))
  return shaper
}
