import type { RainGlyphs } from '../../core/settings'
import type { StreamTarget } from './engine'
import { MARKS, SWITCHBOARD_MARKS } from './marks'

export const KATAKANA = 'ｦｱｳｴｵｶｷｹｺｻｼｽｾｿﾀﾂﾃﾅﾆﾇﾈﾊﾋﾎﾏﾐﾑﾒﾓﾔﾕﾗﾘﾜ'
const DEFAULT_GLYPHS = `${KATAKANA}012345789:=*+<>¦|`
const SWITCHBOARD_GLYPHS = `${SWITCHBOARD_MARKS}0123456789{}[]<>/=+*;#&~`

/** Printable ASCII, for streams that spell something. */
const ASCII = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).join('')
/** Everything the rain can draw. */
export const DRAWABLE = [...new Set([...DEFAULT_GLYPHS, ...ASCII, ...MARKS])]

/** Every character, with an agent's own more often than the others. */
export const favouring = (own: string | undefined, set: RainGlyphs): string =>
  set === 'katakana' ? DEFAULT_GLYPHS + (own ?? '').repeat(2)
    // Katakana has no place among the switchboard's marks.
    : SWITCHBOARD_GLYPHS + [...own ?? ''].filter((glyph) => ASCII.includes(glyph)).join('').repeat(2)

/** What a target's streams are made of: in katakana only its own characters, if it has any. */
export const glyphsFor = ({ glyphs }: Pick<StreamTarget, 'glyphs'>, set: RainGlyphs): string =>
  (set === 'katakana' && glyphs) || favouring(glyphs, set)
