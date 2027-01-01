import { describe, expect, it } from 'vitest'
import { agentColor, contrast, derivePalette, hueGap, PRESETS, readableAgentColor } from './palette'

const presets = Object.entries(PRESETS)

/** A small seeded generator, so a failing pair can be found again. */
function randomColors(count: number): string[] {
  let seed = 7
  return Array.from({ length: count }, () => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0
    return `#${(seed >>> 8).toString(16).padStart(6, '0')}`
  })
}

describe('contrast', () => {
  it('follows WCAG', () => {
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21)
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 1)
  })
})

const colors = randomColors(400)
const pairs = [
  ...presets.map(([, look]) => look),
  ...Array.from({ length: 200 }, (_, i) => ({ accent: colors[i * 2], background: colors[i * 2 + 1] })),
]
const SURFACES = ['bg', 'panel', 'panel-hover'] as const

describe('derivePalette', () => {
  it('keeps all text readable for every preset and 200 random pairs', () => {
    for (const pair of pairs) {
      const { tokens } = derivePalette(pair)
      for (const text of ['text', 'text-dim', 'accent-text', 'error', 'warning', 'ok'] as const) {
        for (const surface of SURFACES) {
          expect(contrast(tokens[text], tokens[surface]), `${text} on ${surface} for ${JSON.stringify(pair)}`).toBeGreaterThanOrEqual(4.5)
        }
      }
      expect(contrast(tokens['on-accent'], tokens.accent)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('makes text, lines and agents stronger in accessible mode, for the same pairs', () => {
    for (const pair of pairs) {
      const { tokens } = derivePalette(pair, true)
      const said = JSON.stringify(pair)
      for (const surface of SURFACES) {
        for (const text of ['text', 'text-dim', 'accent-text', 'error', 'warning', 'ok'] as const) {
          expect(contrast(tokens[text], tokens[surface]), `${text} on ${surface} for ${said}`).toBeGreaterThanOrEqual(4.5)
        }
        expect(contrast(tokens.border, tokens[surface]), `border on ${surface} for ${said}`).toBeGreaterThanOrEqual(3)
        for (const index of [0, 1, 2, 3]) {
          const color = readableAgentColor(agentColor(pair.accent, pair.background, index), pair)
          expect(contrast(color, tokens[surface]), `agent ${index} on ${surface} for ${said}`).toBeGreaterThanOrEqual(4.5)
        }
      }
    }
    for (const [name, look] of presets) {
      const { tokens } = derivePalette(look, true)
      for (const text of ['text', 'text-dim', 'accent-text'] as const) expect(contrast(tokens[text], tokens['panel-hover']), `${text} in ${name}`).toBeGreaterThanOrEqual(7)
    }
  })

  it('says when the accent had to be adjusted to be read as text', () => {
    expect(derivePalette({ accent: '#001a00', background: '#000000' }).adjusted).toBe(true)
    for (const [name, look] of presets) expect(derivePalette(look).adjusted, name).toBe(false)
  })

  it('gives dark text and no glow on a light background', () => {
    const { tokens, light } = derivePalette({ accent: '#00ff41', background: '#ffffff' })
    expect(light).toBe(true)
    expect(contrast(tokens.text, '#000000')).toBeLessThan(contrast(tokens.text, '#ffffff'))
  })

  it('keeps errors and warnings apart from the accent', () => {
    for (const [name, look] of presets) {
      const { tokens } = derivePalette(look)
      expect(hueGap(tokens.error, look.accent), `error in ${name}`).toBeGreaterThan(20)
      expect(hueGap(tokens.warning, look.accent), `warning in ${name}`).toBeGreaterThan(20)
      expect(tokens.error).not.toBe(tokens.warning)
    }
  })
})

describe('agentColor', () => {
  it('gives the first agent the accent, even when that is red', () => {
    for (const [, { accent, background }] of presets) expect(agentColor(accent, background, 0)).toBe(accent)
  })

  it('gives six agents six colours that show up in the rain and are not red', () => {
    for (const [name, { accent, background }] of presets) {
      const colors = [0, 1, 2, 3, 4, 5].map((index) => agentColor(accent, background, index))
      expect(new Set(colors).size, name).toBe(6)
      for (const color of colors) expect(contrast(color, background), `${color} in ${name}`).toBeGreaterThanOrEqual(3)
      for (const color of colors.slice(1)) expect(hueGap(color, '#ff0000'), `${color} in ${name}`).toBeGreaterThanOrEqual(19)
    }
  })

  it('stays visible with an accent as dark as the background', () => {
    for (const index of [0, 1, 2, 30]) expect(contrast(agentColor('#000000', '#000000', index), '#000000')).toBeGreaterThanOrEqual(3)
  })
})
