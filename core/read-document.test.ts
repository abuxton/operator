import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readDocument, splitLead, type Block, type Inline } from './read-document'

const words = (parts: Inline[]): string => parts.map((part) => (typeof part === 'string' ? part : part.type === 'code' ? part.text : words(part.parts))).join('')
const all = (blocks: Block[]): string => blocks.map((block) => {
  if (block.type === 'code') return block.text
  if (block.type === 'list') return block.items.map(all).join('\n')
  if (block.type === 'table') return [block.head, ...block.rows].map((row) => row.map(words).join(' ')).join('\n')
  return words(block.parts)
}).join('\n')
const p = (...parts: Inline[]): Block => ({ type: 'paragraph', parts })

describe('readDocument', () => {
  it('knows headings, emphasis, code, lists and tables', () => {
    expect(readDocument('## A *b*\n\nSome **bold `x`**\ntext.')).toEqual([
      { type: 'heading', level: 2, parts: ['A ', { type: 'italic', parts: ['b'] }] },
      p('Some ', { type: 'bold', parts: ['bold ', { type: 'code', text: 'x' }] }, ' text.'),
    ])
    expect(readDocument('3. a\n   - b\n4. c')).toEqual([{ type: 'list', start: 3, items: [[p('a'), { type: 'list', items: [[p('b')]] }], [p('c')]] }])
    expect(readDocument('```sh\nls <b>\n```')).toEqual([{ type: 'code', text: 'ls <b>' }])
    expect(readDocument('|a|b|\n|-|-|\n|1|`c`|')).toEqual([{ type: 'table', head: [['a'], ['b']], rows: [[['1'], [{ type: 'code', text: 'c' }]]] }])
  })

  it('makes a link only of an https address, and shows it as it is opened', () => {
    expect(readDocument('[a](https://EXAMPLE.com/x)')).toEqual([p({ type: 'link', href: 'https://example.com/x', parts: ['a'] })])
    for (const href of ['http://example.com', 'javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'file:///etc/passwd', 'data:text/html,x', './other.md', '//example.com', '#here', 'https://']) {
      expect(readDocument(`[a](${href})`), href).toEqual([p('a')])
    }
  })

  it('keeps HTML and pictures only as words', () => {
    const read = readDocument('<script>alert(1)</script>\n\nhi <b onclick="x">there</b> <img src=x onerror=y>\n\n![a picture](https://example.com/p.png)\n\n> quoted ~~gone~~')
    expect(read.every(({ type }) => type === 'paragraph')).toBe(true)
    expect(all(read)).toBe('<script>alert(1)</script>\nhi <b onclick="x">there</b> <img src=x onerror=y>\na picture\nquoted gone')
    expect(readDocument('<!-- a note -->\n\nhi')).toEqual([p('hi')])
  })

  it('leaves out the facts, and copes with marks out of place', () => {
    expect(all(readDocument('a\n\n<!-- facts -->\n\n### Secret\n\n<!-- /facts -->\n\nb'))).toBe('a\nb')
    expect(all(readDocument('a\n\n<!-- /facts -->\n\nb\n\n<!-- facts -->\n\nc'))).toBe('a\nb\nc')
  })

  it.each([
    ['lists nested 1,000 deep on one line', '- '.repeat(1000) + 'end'],
    ['lists nested over many lines', Array.from({ length: 440 }, (_, i) => `${' '.repeat(i * 2)}- a`).join('\n') + 'end'],
    ['quotes', '>'.repeat(100_000) + 'end'],
    ['numbers', '1. '.repeat(33_000) + 'end'],
    ['a 100 KB line', 'a'.repeat(100_000) + 'end'],
    ['stars that never close', '*a **a '.repeat(14_000) + 'end'],
    ['brackets', '![['.repeat(33_000) + 'end'],
  ])('reads %s quickly, and loses nothing', (_name, text) => {
    const from = performance.now()
    const read = readDocument(text)
    expect(performance.now() - from).toBeLessThan(1500)
    expect(JSON.stringify(read)).toContain('end')
    let deepest = 0
    const visit = (blocks: Block[], depth: number): void => blocks.forEach((block) => {
      deepest = Math.max(deepest, depth)
      if (block.type === 'list') block.items.forEach((item) => visit(item, depth + 1))
    })
    visit(read, 0)
    expect(deepest).toBeLessThanOrEqual(11)
  })

  const ids = readdirSync('plugins', { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name)
  it.each(ids)('reads the document of %s with nothing left out but the facts', (id) => {
    const source = readFileSync(`plugins/${id}/README.md`, 'utf8').replace(/<!-- facts -->[^]*<!-- \/facts -->/, '')
    const plain = (text: string) => text.replace(/\]\([^)]*\)|[^\p{L}\p{N}]+/gu, ' ').trim()
    expect(plain(all(readDocument(readFileSync(`plugins/${id}/README.md`, 'utf8'))))).toBe(plain(source))
  })
})

it('splitLead takes the name and first paragraph off, when they are there', () => {
  expect(splitLead(readDocument('# A\n\nWhat it is.\n\n## B'))).toEqual({ lead: ['What it is.'], rest: readDocument('## B') })
  expect(splitLead(readDocument('## B\n\ntext'))).toEqual({ rest: readDocument('## B\n\ntext') })
  expect(splitLead([])).toEqual({ rest: [] })
})
