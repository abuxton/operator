/** Characters that show nothing, or turn text round. Joined emoji need U+200D, so those are left out. */
export const HIDDEN = /[^\P{Cc}\t\n\r\f]|(?<!\p{Extended_Pictographic}\uFE0F?|\p{Emoji_Modifier})\u200D|\u200D(?!\p{Extended_Pictographic})|[^\P{Cf}\u200D]|[\u115F\u1160\u2800\u3164\uFFA0]|[\u{E0100}-\u{E01EF}]/gu

export const codePoint = (char: string) => `U+${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`

/** A text in pieces, with each character that wouldn't show by its code point. */
export function showHidden(text: string): { text: string; hidden?: true }[] {
  const parts: { text: string; hidden?: true }[] = []
  let from = 0
  for (const { 0: char, index } of text.matchAll(HIDDEN)) {
    if (index > from) parts.push({ text: text.slice(from, index) })
    parts.push({ text: codePoint(char), hidden: true })
    from = index + char.length
  }
  if (from < text.length) parts.push({ text: text.slice(from) })
  return parts
}
