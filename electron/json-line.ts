// eslint-disable-next-line no-control-regex -- JSON doesn't allow them in text
const TOKEN = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null|[{}[\],:]/y

/** The line with the first mistake in text that isn't valid JSON. JSON.parse only gives a position for some mistakes. */
export function jsonErrorLine(text: string): number {
  let at = 0
  const space = () => { while (' \t\r\n'.includes(text[at] || 'x')) at++ }
  const next = (allowed: (token: string) => boolean): string => {
    space()
    TOKEN.lastIndex = at
    const token = TOKEN.exec(text)?.[0]
    if (token === undefined || !allowed(token)) throw new SyntaxError()
    at += token.length
    return token
  }
  const isText = (token: string) => token.startsWith('"')

  function value(first = next(() => true)): void {
    if (first === '{' || first === '[') {
      const end = first === '{' ? '}' : ']'
      const item = (token: string) => {
        if (first === '[') return value(token)
        next((one) => one === ':')
        value()
      }
      const starts = (token: string) => (first === '{' ? isText(token) : !']},:'.includes(token))
      let token = next((one) => one === end || starts(one))
      while (token !== end) {
        item(token)
        if (next((one) => one === end || one === ',') === end) return
        const comma = at - 1
        space()
        // One comma too many: point at it, not at the bracket after it.
        if (text[at] === end) at = comma
        token = next(starts)
      }
    } else if ('}],:'.includes(first)) {
      at -= first.length
      throw new SyntaxError()
    }
  }

  try { value() } catch { /* `at` is where it went wrong. */ }
  space()
  return text.slice(0, at).split('\n').length
}
