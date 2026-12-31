import { expect, it } from 'vitest'
import { DRAWABLE, favouring, glyphsFor, KATAKANA } from './glyphs'

it('keeps katakana as it was, and out of the switchboard', () => {
  expect(glyphsFor({}, 'katakana')).toContain(KATAKANA)
  expect(glyphsFor({ glyphs: 'ﾃﾓ01' }, 'katakana')).toBe('ﾃﾓ01')
  const switchboard = glyphsFor({ glyphs: 'ﾃﾓ@!' }, 'switchboard')
  expect(switchboard).toContain('@')
  expect([...switchboard].some((glyph) => KATAKANA.includes(glyph))).toBe(false)
})

it('can draw everything that rain is made of', () => {
  for (const set of ['katakana', 'switchboard'] as const) {
    for (const glyph of favouring('@!', set)) expect(DRAWABLE).toContain(glyph)
  }
})
