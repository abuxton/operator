import { expect, it } from 'vitest'
import { showHidden } from './hidden-text'

it('shows what wouldn\'t show, and keeps the rest as it is', () => {
  expect(showHidden('a\u200Bb\u202E')).toEqual([{ text: 'a' }, { text: 'U+200B', hidden: true }, { text: 'b' }, { text: 'U+202E', hidden: true }])
  expect(showHidden('plain \u{1F469}\u200D\u{1F4BB}\t')).toEqual([{ text: 'plain \u{1F469}\u200D\u{1F4BB}\t' }])
  expect(showHidden('')).toEqual([])
})
