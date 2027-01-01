// Turns two chosen colours, an accent and a background, into every colour the app uses.
// This is also the one place that guarantees text can be read (design spec, section 5.4).

export interface Look { accent: string; background: string }

export const PRESETS = {
  Phosphor: { accent: '#00ff41', background: '#030a05' },
  Amber: { accent: '#ffb000', background: '#0c0700' },
  Ice: { accent: '#5ce1ff', background: '#02080c' },
  Ultraviolet: { accent: '#b48cff', background: '#07040e' },
  Ember: { accent: '#ff5a4d', background: '#0d0303' },
  Bone: { accent: '#e8e6df', background: '#0a0a0a' },
} as const satisfies Record<string, Look>
export type PresetName = keyof typeof PRESETS

/** Applied as `--op-<token>`. */
export type Token =
  | 'bg' | 'panel' | 'panel-hover' | 'border'
  | 'text' | 'text-dim'
  /** `accent` fills shapes, `on-accent` is text on that fill, `accent-text` is the accent used as text. */
  | 'accent' | 'on-accent' | 'accent-text'
  | 'rain-head' | 'rain' | 'rain-dim'
  | 'error' | 'warning' | 'ok'

export interface Palette {
  tokens: Record<Token, string>
  /** The accent couldn't be read as text on this background, so text uses another shade of it. */
  adjusted: boolean
  light: boolean
}

type Rgb = [number, number, number]

const TEXT_CONTRAST = 4.5
/** What accessible mode aims for. A mid-grey background can't reach it, and gets white or black text then. */
const STRONG_CONTRAST = 7
/** What WCAG asks of lines and shapes that mean something. */
const LINE_CONTRAST = 3
const RAIN_CONTRAST = 3

const rgb = (hex: string): Rgb => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Rgb
const toHex = (channels: number[]) =>
  `#${channels.map((value) => Math.round(Math.max(0, Math.min(255, value))).toString(16).padStart(2, '0')).join('')}`

const mix = (from: string, to: string, amount: number) => {
  const target = rgb(to)
  return toHex(rgb(from).map((value, i) => value + (target[i] - value) * amount))
}

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((value) => {
    const channel = value / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** The WCAG contrast ratio, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** White or black, whichever stands out more. At least 4.58:1 against any colour. */
const opposite = (color: string) => (contrast('#ffffff', color) > contrast('#000000', color) ? '#ffffff' : '#000000')

/** The nearest shade of `color` with at least `ratio` against every surface. */
function readable(color: string, surfaces: string[], ratio: number): string {
  const pole = opposite(surfaces[0])
  for (let step = 0; step < 40; step++) {
    const shade = mix(color, pole, step / 40)
    if (surfaces.every((surface) => contrast(shade, surface) >= ratio)) return shade
  }
  return pole
}

function toHsl(hex: string): { hue: number; saturation: number; lightness: number } {
  const [r, g, b] = rgb(hex).map((value) => value / 255)
  const max = Math.max(r, g, b)
  const range = max - Math.min(r, g, b)
  const lightness = max - range / 2
  if (range === 0) return { hue: 0, saturation: 0, lightness }
  const sector = max === r ? (g - b) / range : max === g ? (b - r) / range + 2 : (r - g) / range + 4
  return { hue: (sector * 60 + 360) % 360, saturation: range / (1 - Math.abs(2 * lightness - 1)), lightness }
}

function fromHsl(hue: number, saturation: number, lightness: number): string {
  const channel = (offset: number) => {
    const k = (offset + hue / 30) % 12
    return 255 * (lightness - saturation * Math.min(lightness, 1 - lightness) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))
  }
  return toHex([channel(0), channel(8), channel(4)])
}

const angle = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180)
const isGrey = (saturation: number) => saturation < 0.3

/** How many degrees apart two hues are. A grey has no hue, so it is as far as can be from any colour. */
export function hueGap(a: string, b: string): number {
  const [x, y] = [toHsl(a), toHsl(b)]
  return isGrey(x.saturation) || isGrey(y.saturation) ? 180 : angle(x.hue, y.hue)
}

/** Status colours in order of preference: the first that isn't close to the accent is used. */
const STATUS = {
  error: ['#ff6b5e', '#ff5fd2'],
  warning: ['#ffc24a', '#eaff6a'],
  ok: ['#5fe39a', '#6fd0ff'],
}

/** `strong` is for accessible mode. */
export function derivePalette({ accent, background: bg }: Look, strong = false): Palette {
  const pole = opposite(bg)
  // On a mid-grey background a tint towards the accent can leave no readable text colour. Tint the other way then.
  const surface = (amount: number) => {
    const tinted = mix(bg, accent, amount)
    return contrast(tinted, pole) >= TEXT_CONTRAST ? tinted : mix(bg, pole === '#ffffff' ? '#000000' : '#ffffff', amount)
  }
  const surfaces = [bg, surface(0.05), surface(0.11)]
  const text = (color: string) => readable(color, surfaces, strong ? STRONG_CONTRAST : TEXT_CONTRAST)
  const border = mix(bg, accent, 0.24)
  const status = (options: string[]) => text(options.find((color) => hueGap(color, accent) > 25) ?? options[0])
  const accentText = text(accent)
  const rain = readable(accent, [bg], RAIN_CONTRAST)

  return {
    adjusted: accentText !== accent.toLowerCase(),
    light: luminance(bg) > 0.4,
    tokens: {
      bg,
      panel: surfaces[1],
      'panel-hover': surfaces[2],
      border: strong ? readable(border, surfaces, LINE_CONTRAST) : border,
      text: text(mix(accent, pole, 0.68)),
      'text-dim': text(mix(bg, accent, 0.6)),
      accent,
      'on-accent': opposite(accent),
      'accent-text': accentText,
      'rain-head': mix(accent, pole, 0.86),
      rain,
      'rain-dim': mix(bg, rain, 0.16),
      error: status(STATUS.error),
      warning: status(STATUS.warning),
      ok: status(STATUS.ok),
    },
  }
}

// Degrees either side of the accent, nearest first, with no two the same.
const HUE_SHIFTS = [42, -48, 84, -96, 126, -144, 168, 21, -24, 63, -72, 105, -120, 147]
// A near-grey accent has no hue to shift, so its agents start from blue-green and amber.
const HUES_FOR_GREY = [192, 36, 140, 280, 70, 320, 230]
const RED_GAP = 20

/**
 * The colour of the agent that was seen `index`th. The first takes the accent itself, and the rest are
 * hues either side of it that skip red, because red means an error.
 */
export function agentColor(accent: string, background: string, index: number): string {
  if (index === 0) return readable(accent, [background], RAIN_CONTRAST)
  const { hue, saturation, lightness } = toHsl(accent)
  const grey = isGrey(saturation)
  const hues = (grey ? HUES_FOR_GREY : HUE_SHIFTS.map((shift) => (hue + shift + 360) % 360))
    .filter((candidate) => angle(candidate, 0) >= RED_GAP)
  const color = fromHsl(hues[(index - 1) % hues.length], grey ? 0.6 : saturation, Math.max(0.35, Math.min(0.7, lightness)))
  // More agents than hues: go round again, each time a step paler or darker.
  const round = Math.floor((index - 1) / hues.length)
  return readable(mix(color, opposite(background), Math.min(0.6, round * 0.3)), [background], RAIN_CONTRAST)
}

/** The nearest shade of an agent's colour that can be read as text on every surface, for accessible mode. */
export function readableAgentColor(color: string, look: Look): string {
  const { tokens } = derivePalette(look, true)
  return readable(color, [tokens.bg, tokens.panel, tokens['panel-hover']], TEXT_CONTRAST)
}
