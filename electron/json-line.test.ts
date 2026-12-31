import { expect, it } from 'vitest'
import { jsonErrorLine } from './json-line'

it.each([
  ['a missing comma', '{\n  "a": 1\n  "b": 2\n}', 3],
  ['a comma too many', '{\n  "a": 1,\n}', 2],
  ['a comment', '{\n  "a": 1, // one\n  "b": 2\n}', 2],
  ['no quotes on a name', '{\n  "a": [1, { "x": null }],\n\n  b: 2\n}', 4],
  ['a single quote', "{\n  \"a\": 'x'\n}", 2],
  ['text with no end', '{\n  "a": "x\n}', 2],
  ['half a file', '{\n  "a": 1,\n  "b"', 3],
  ['something after the end', '{\n  "a": {}\n}\n}', 4],
  ['a colon in a list', '[1,\n:]', 2],
  ['nothing', '', 1],
])('%s', (_name, text, line) => {
  expect(() => { JSON.parse(text) }).toThrow()
  expect(jsonErrorLine(text)).toBe(line)
})
