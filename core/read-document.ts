import { Lexer, type Token, type Tokens } from 'marked'
import { END, START } from './plugin-doc'

/** Text, or text with a meaning. Nothing here is ever HTML. */
export type Inline =
  | string
  | { type: 'bold' | 'italic'; parts: Inline[] }
  | { type: 'code'; text: string }
  /** `href` is always https. */
  | { type: 'link'; href: string; parts: Inline[] }

export type Block =
  | { type: 'heading'; level: number; parts: Inline[] }
  | { type: 'paragraph'; parts: Inline[] }
  | { type: 'code'; text: string }
  /** Numbered when it has a `start`. */
  | { type: 'list'; start?: number; items: Block[][] }
  | { type: 'table'; head: Inline[][]; rows: Inline[][][] }

/** What is nested deeper is shown as it was written. No real document gets there. */
const MAX_DEPTH = 10

const httpsOnly = (address: string): string | undefined =>
  (/^https:/i.test(address) && URL.canParse(address) ? new URL(address).href : undefined)
const withoutComments = (html: string) => html.replace(/<!--[^]*?(?:-->|$)/g, '')
const paragraph = (text: string): Block[] => (text.trim() ? [{ type: 'paragraph', parts: [text.trim()] }] : [])

/** Joins neighbouring texts, and drops empty ones. */
function joined(parts: Inline[]): Inline[] {
  const result: Inline[] = []
  for (const part of parts) {
    const last = result.length - 1
    if (typeof part === 'string' && typeof result[last] === 'string') result[last] += part
    else if (part !== '') result.push(part)
  }
  return result
}

const inlines = (tokens: Token[] | undefined, depth: number): Inline[] => joined((tokens ?? []).flatMap((token) => inline(token, depth)))

function inline(token: Token, depth: number): Inline[] {
  if (depth > MAX_DEPTH) return [token.raw]
  const inside = () => inlines((token as Tokens.Generic).tokens, depth + 1)
  switch (token.type) {
    case 'strong': return [{ type: 'bold', parts: inside() }]
    case 'em': return [{ type: 'italic', parts: inside() }]
    case 'codespan': return [{ type: 'code', text: token.text }]
    case 'link': {
      const href = httpsOnly(token.href)
      return href ? [{ type: 'link', href, parts: inside() }] : inside()
    }
    case 'br': return [' ']
    case 'checkbox': return [token.checked ? '[x] ' : '[ ] ']
    case 'html': return [withoutComments(token.text)]
    case 'del': return inside()
    // Text, a picture's description, and whatever marked learns next.
    default: return [String((token as Tokens.Generic).text ?? token.raw).replaceAll('\n', ' ')]
  }
}

function block(token: Token, depth: number): Block[] {
  if (depth > MAX_DEPTH) return paragraph(token.raw)
  switch (token.type) {
    case 'heading': return [{ type: 'heading', level: token.depth, parts: inlines(token.tokens, depth) }]
    case 'code': return [{ type: 'code', text: token.text }]
    case 'blockquote': return blocks(token.tokens, depth + 1)
    case 'list': {
      const { ordered, start, items } = token as Tokens.List
      return [{ type: 'list', ...(ordered && { start: Number(start) }), items: items.map((item) => blocks(item.tokens, depth + 1)) }]
    }
    case 'table': {
      const { header, rows } = token as Tokens.Table
      const row = (cells: Tokens.TableCell[]) => cells.map((cell) => inlines(cell.tokens, depth))
      return [{ type: 'table', head: row(header), rows: rows.map(row) }]
    }
    case 'html': return paragraph(withoutComments(token.text))
    case 'space': case 'hr': case 'def': return []
    default: {
      const parts = inlines((token as Tokens.Generic).tokens ?? [{ type: 'text', raw: token.raw, text: token.raw }], depth)
      return parts.length ? [{ type: 'paragraph', parts }] : []
    }
  }
}

const blocks = (tokens: Token[] | undefined, depth: number): Block[] => (tokens ?? []).flatMap((token) => block(token, depth))

function withoutFacts(text: string): string {
  const start = text.indexOf(START)
  const end = text.indexOf(END, start)
  return start < 0 || end < 0 ? text : text.slice(0, start) + text.slice(end + END.length)
}

/**
 * A plugin's document as a list of known parts, without its facts. It may be anyone's, so it is never turned into HTML:
 * HTML and pictures come out as words, and only https addresses are links.
 */
export function readDocument(source: string): Block[] {
  const text = withoutFacts(source.replaceAll('\r\n', '\n'))
  let tokens: Token[]
  try {
    tokens = new Lexer({ gfm: true }).lex(text)
  } catch {
    // Nested so deep that marked gives up.
    return text.split(/\n\s*\n/).flatMap(paragraph)
  }
  return blocks(tokens, 0)
}

/** Takes off the name and the first paragraph, which the page shows at its top. */
export function splitLead(document: Block[]): { lead?: Inline[]; rest: Block[] } {
  const [title, lead, ...rest] = document
  return title?.type === 'heading' && title.level === 1 && lead?.type === 'paragraph' ? { lead: lead.parts, rest } : { rest: document }
}
