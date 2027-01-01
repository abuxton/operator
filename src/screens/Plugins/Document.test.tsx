import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { readDocument } from '../../../core/read-document'
import { Document } from './Document'

const html = (text: string) => renderToStaticMarkup(<Document blocks={readDocument(text)} />)

it('draws what a stranger wrote as words, never as HTML', () => {
  const shown = html('<script>alert(1)</script>\n\na <img src=x onerror=alert(1)>\n\n![p](https://example.com/p.png)\n\n[j](javascript:alert(1)) [f](file:///etc/passwd) [h](http://example.com)\n\n`<b>`')
  expect(shown).not.toMatch(/<(script|img|a|iframe)\b/)
  expect(shown).toContain('&lt;script&gt;')
})

it('starts headings under the section, and shows where a link goes', () => {
  expect(html('## A\n\n### B')).toBe('<h3>A</h3><h4>B</h4>')
  const link = html('[here](https://example.com/x)')
  expect(link).toContain('aria-description="https://example.com/x"')
  expect(link.match(/https:\/\/example\.com\/x/g)).toHaveLength(3)
})

it('puts COPY beside code, and nothing that runs it', () => {
  const buttons = html('```\nrm x\n```').match(/<button/g)
  expect(buttons).toHaveLength(1)
  expect(html('```\nrm x\n```')).toContain('COPY')
})

it('draws lists nested 1,000 deep', () => {
  expect(html(`${'- '.repeat(1000)}end`)).toContain('end')
})
