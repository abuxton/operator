import type { StreamTarget } from './engine'

export const KATAKANA = 'ｦｱｳｴｵｶｷｹｺｻｼｽｾｿﾀﾂﾃﾅﾆﾇﾈﾊﾋﾎﾏﾐﾑﾒﾓﾔﾕﾗﾘﾜ'
const DEFAULT_GLYPHS = `${KATAKANA}012345789:=*+<>¦|`

/** Printable ASCII, for streams that spell something. */
const ASCII = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).join('')
/** Everything the rain can draw. */
export const DRAWABLE = [...new Set(DEFAULT_GLYPHS + ASCII)]

/** The only source of a stream's characters, so a later shorthand needs no change to the engine. */
export const glyphsFor = (target: StreamTarget): string => target.glyphs || DEFAULT_GLYPHS
