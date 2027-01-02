// Operator's own sounds, made from oscillators and noise. Nothing is sampled, and nothing comes from a film.
// Each takes any audio context, so the same code plays live and renders to a file. It imports nothing, so that
// e2e/sound.spec.ts can run it in a page by itself. Ideas came from the sounds named in credits.ts.

export interface SoundOptions {
  /** A breaker slams, a generator winds up, plugs are driven home, and the whole hall drops into a rumble. */
  boot: undefined
  /** A steel shutter runs down with the rain, and slams. `screen` is its place in the sidebar, and picks the note. */
  load: { screen: number }
  /** Downpour turns into Monitors: a bolt is driven home for each session that lands. */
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

/** A bare hall: what goes in comes out at once, and again a few times, each fainter and duller. */
function echo(ctx: BaseAudioContext, out: AudioNode): AudioNode {
  const entry = ctx.createGain()
  const delay = ctx.createDelay(0.5)
  const again = ctx.createGain()
  const dull = ctx.createBiquadFilter()
  delay.delayTime.value = 0.09
  again.gain.value = 0.38
  dull.type = 'lowpass'
  dull.frequency.value = 2200
  entry.connect(out)
  entry.connect(delay)
  delay.connect(dull).connect(again).connect(delay)
  again.connect(out)
  return entry
}

/** Distortion, with the fizz taken off. It gives low notes the overtones that small speakers need to let them be heard. */
function drive(ctx: BaseAudioContext, out: AudioNode, { amount, below }: { amount: number; below: number }): AudioNode {
  const shaper = ctx.createWaveShaper()
  const filter = ctx.createBiquadFilter()
  shaper.curve = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh((i / 1024 - 1) * amount))
  filter.type = 'lowpass'
  filter.frequency.value = below
  shaper.connect(filter).connect(out)
  return shaper
}

interface Slam { from: number; to: number; lasts: number; level: number }

/** Something very heavy lands. */
function slam(ctx: BaseAudioContext, out: AudioNode, at: number, { from, to, lasts, level }: Slam): void {
  tone(ctx, out, at, { from, to, lasts: lasts * 0.5, level })
  tone(ctx, out, at, { from: to * 1.3, to, lasts, level: level * 0.8 })
  hiss(ctx, out, at, { from: 700, to: 90, lasts: Math.min(0.12, lasts), level: level * 1.2, sharpness: 0.7 })
}

/** Where the metal rings: bright, and out of the way of the low notes. */
const hallOf = (ctx: BaseAudioContext, out: AudioNode): AudioNode => echo(ctx, drive(ctx, out, { amount: 2, below: 3500 }))

/** The overtones of struck plate. They fit no scale, which is what makes it sound like metal. */
const PLATE = [1, 1.47, 2.09, 2.56, 3.39, 4.08]

function clang(ctx: BaseAudioContext, out: AudioNode, at: number, { pitch, lasts, level }: { pitch: number; lasts: number; level: number }): void {
  PLATE.forEach((ratio, i) => tone(ctx, out, at, { from: pitch * ratio, to: pitch * ratio * 0.98, lasts: lasts / (1 + i * 0.35), level: level / (1 + i * 0.5), type: i % 2 ? 'square' : 'triangle' }))
}

/** Noise that a list of loudnesses shapes, sample by sample, and a filter thins out. */
function shaped(ctx: BaseAudioContext, out: AudioNode, at: number, { lasts, above, fill }: { lasts: number; above: number; fill(samples: Float32Array, rate: number): void }): void {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * lasts), ctx.sampleRate)
  const source = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  fill(buffer.getChannelData(0), ctx.sampleRate)
  source.buffer = buffer
  filter.type = 'highpass'
  filter.frequency.value = above
  source.connect(filter).connect(out)
  source.start(at)
}

/** High voltage jumps a gap: sparks of a few thousandths of a second, never evenly spaced. */
function crackle(ctx: BaseAudioContext, out: AudioNode, at: number, { lasts, level, sparks, seed }: { lasts: number; level: number; sparks: number; seed: number }): void {
  shaped(ctx, out, at, { lasts, above: 1400, fill(samples, rate) {
    const next = repeatable(seed)
    for (let spark = 0; spark < sparks; spark++) {
      const start = Math.floor(next() * samples.length)
      const loud = level * (0.3 + 0.7 * next() ** 2)
      const fades = rate * (0.001 + 0.006 * next())
      for (let i = 0; i < fades * 5 && start + i < samples.length; i++) samples[start + i] += (next() * 2 - 1) * loud * Math.exp(-i / fades)
    }
  } })
}

/** A bad signal: coarse noise that holds each value too long, and drops out. */
function badSignal(ctx: BaseAudioContext, out: AudioNode, at: number, { lasts, level, seed }: { lasts: number; level: number; seed: number }): void {
  shaped(ctx, out, at, { lasts, above: 120, fill(samples, rate) {
    const next = repeatable(seed)
    for (let i = 0; i < samples.length;) {
      const ends = Math.min(samples.length, i + Math.floor(rate * (0.012 + 0.03 * next())))
      const holds = Math.floor(rate / (500 + 3500 * next()))
      const loud = next() < 0.4 ? 0 : level
      for (let value = 0, n = 0; i < ends; i++, n++) {
        if (n % holds === 0) value = next() * 2 - 1
        samples[i] = value * loud
      }
    }
  } })
}

/** A sheet of metal comes down, rings and washes away. */
function crash(ctx: BaseAudioContext, out: AudioNode, at: number, { pitch, lasts, level }: { pitch: number; lasts: number; level: number }): void {
  clang(ctx, out, at, { pitch, lasts, level })
  clang(ctx, out, at + 0.012, { pitch: pitch * 2.76, lasts: lasts * 0.8, level: level * 0.5 })
  hiss(ctx, out, at, { from: 5200, to: 700, lasts, level: level * 1.4, sharpness: 0.5 })
}

interface Engine { from: number; to: number; lasts: number; level: number; beats: [number, number] }

/** Two big motors slightly out of step, and a smaller one. They swell, and judder at `beats` a second, from the first speed to the second. */
function engine(ctx: BaseAudioContext, out: AudioNode, at: number, { from, to, lasts, level, beats }: Engine): void {
  const swell = ctx.createGain()
  const judder = ctx.createGain()
  const shake = ctx.createOscillator()
  const depth = ctx.createGain()
  judder.gain.value = 0.6
  depth.gain.value = 0.4
  shake.type = 'square'
  shake.frequency.setValueAtTime(beats[0], at)
  shake.frequency.exponentialRampToValueAtTime(beats[1], at + lasts)
  shake.connect(depth).connect(judder.gain)
  judder.connect(drive(ctx, swell, { amount: 1.6, below: 900 }))
  swell.connect(out)
  swell.gain.setValueAtTime(level * 0.35, at)
  swell.gain.linearRampToValueAtTime(level, at + lasts * 0.85)
  swell.gain.exponentialRampToValueAtTime(SILENT, at + lasts)
  const motors = [1, 1.013, 2.02].map((step) => {
    const motor = ctx.createOscillator()
    motor.type = 'sawtooth'
    motor.frequency.setValueAtTime(from * step, at)
    motor.frequency.exponentialRampToValueAtTime(to * step, at + lasts)
    motor.connect(judder)
    return motor
  })
  for (const source of [shake, ...motors]) {
    source.start(at)
    source.stop(at + lasts)
  }
}

const boot: Recipe<undefined> = (ctx, out, at) => {
  const rough = drive(ctx, out, { amount: 3, below: 1100 })
  const hall = hallOf(ctx, out)
  // The breaker.
  slam(ctx, rough, at, { from: 150, to: 38, lasts: 0.5, level: 0.5 })
  clang(ctx, hall, at, { pitch: 140, lasts: 0.35, level: 0.18 })
  // The generator winds up.
  engine(ctx, out, at + 0.05, { from: 28, to: 62, lasts: 1.66, level: 0.24, beats: [7, 26] })
  crackle(ctx, hall, at + 0.1, { lasts: 1.2, level: 0.3, sparks: 34, seed: 7 })
  // Plugs, driven home with the picture.
  for (let i = 0; i < 5; i++) {
    const hit = at + 0.38 + i * 0.2
    slam(ctx, rough, hit, { from: 110, to: 45, lasts: 0.14, level: 0.4 })
    clang(ctx, hall, hit, { pitch: 170 + ((i * 3) % 5) * 22, lasts: 0.16, level: 0.14 })
  }
  // The other end answers, in a growl, on a bad line.
  badSignal(ctx, rough, at + 1.36, { lasts: 0.36, level: 0.16, seed: 11 })
  engine(ctx, out, at + 1.36, { from: 98, to: 73, lasts: 0.36, level: 0.3, beats: [40, 55] })
  hiss(ctx, rough, at + 1.36, { from: 300, to: 1100, lasts: 0.36, level: 0.3, sharpness: 4 })
  // Connected.
  slam(ctx, rough, at + 1.76, { from: 170, to: 33, lasts: 1, level: 0.7 })
  crash(ctx, hall, at + 1.76, { pitch: 110, lasts: 0.85, level: 0.22 })
}

/** Semitones above the lowest note: one for each screen in the sidebar. */
const NOTES = [0, 1, 3, 5, 6, 8, 10]
const LOWEST = 36.7

export const noteOf = (screen: number): number => LOWEST * 2 ** (NOTES[screen % NOTES.length] / 12)

const LINKS = 12
/** When the shutter slams, which is when the rain has fallen and the screen resolves. */
const SLAM = 0.95

const load: Recipe<{ screen: number }> = (ctx, out, at, { screen }) => {
  const note = noteOf(screen)
  const rough = drive(ctx, out, { amount: 3, below: 1000 })
  const hall = hallOf(ctx, out)
  engine(ctx, out, at, { from: note * 1.6, to: note, lasts: SLAM - 0.04, level: 0.26, beats: [34, 12] })
  // Its chain runs out, faster and faster.
  for (let i = 0; i < LINKS; i++) {
    const link = at + SLAM * (i / LINKS) ** 0.75
    tone(ctx, rough, link, { from: note * 2.6, to: note * 1.2, lasts: 0.05, level: 0.09 })
    clang(ctx, hall, link, { pitch: note * 6.3, lasts: 0.06, level: 0.045 })
  }
  // The picture breaks up just before it lands.
  badSignal(ctx, rough, at + SLAM - 0.3, { lasts: 0.28, level: 0.07, seed: 20 + screen })
  slam(ctx, rough, at + SLAM, { from: 160, to: note * 0.9, lasts: 0.75, level: 0.75 })
  crash(ctx, hall, at + SLAM, { pitch: note * 3, lasts: 0.7, level: 0.14 })
  crackle(ctx, hall, at + SLAM + 0.05, { lasts: 0.5, level: 0.16, sparks: 12, seed: 40 + screen })
}

const MOST_BOLTS = 12

/** When each bolt goes in, in seconds from the start. The last one is just before the glide ends. */
export function settleHits({ sessions, durationMs }: SoundOptions['settle']): number[] {
  const count = Math.min(MOST_BOLTS, sessions)
  const [first, last] = [0.35, 0.96].map((part) => (part * durationMs) / 1000)
  return Array.from({ length: count }, (_, i) => first + ((last - first) * (i + 1)) / count)
}

const settle: Recipe<SoundOptions['settle']> = (ctx, out, at, options) => {
  const seconds = options.durationMs / 1000
  const rough = drive(ctx, out, { amount: 3, below: 1200 })
  const hall = hallOf(ctx, out)
  engine(ctx, out, at, { from: 31, to: 52, lasts: seconds, level: 0.24, beats: [9, 22] })
  crackle(ctx, hall, at, { lasts: seconds, level: 0.2, sparks: 22, seed: 3 })
  settleHits(options).forEach((after, i, all) => {
    const last = i === all.length - 1
    slam(ctx, rough, at + after, { from: 130, to: last ? 36 : 50, lasts: last ? 0.5 : 0.1, level: last ? 0.65 : 0.45 })
    if (last) crash(ctx, hall, at + after, { pitch: 110, lasts: 0.55, level: 0.2 })
    else clang(ctx, hall, at + after, { pitch: 190 + i * 9, lasts: 0.07, level: 0.12 })
  })
}

export const RECIPES: { [Name in SoundName]: Recipe<SoundOptions[Name]> } = { boot, load, settle }

/** After how many seconds a sound is over, echo included. */
export const LASTS: { [Name in SoundName]: (options: SoundOptions[Name]) => number } = {
  boot: () => 2.9,
  load: () => 2.3,
  settle: ({ durationMs }) => durationMs / 1000 + 0.9,
}

/** The loudest that Operator gets at full volume: -6 dBFS. Low notes need the room. */
export const CEILING = 0.5

/** Leaves quiet sound as it is, and bends what is loud so that it never passes the ceiling. */
export function limiter(ctx: BaseAudioContext): AudioNode {
  const shaper = ctx.createWaveShaper()
  shaper.curve = Float32Array.from({ length: 2049 }, (_, i) => CEILING * Math.tanh((i / 1024 - 1) / CEILING))
  return shaper
}
