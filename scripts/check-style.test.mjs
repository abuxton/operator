import { expect, test } from 'vitest'
import { artProblems, colorProblems } from './check-style.mjs'

test('finds colours written outside the theme', () => {
  for (const bad of ['color: #fff;', "fill('#00ff41')", 'rgb(0 0 0)', 'rgba(1,2,3,.4)', 'hsl(1 2% 3%)']) expect(colorProblems(bad), bad).toHaveLength(1)
  for (const good of ['color: var(--op-text);', "document.querySelector('#root')", 'const rgb = 1', '&#40;']) expect(colorProblems(good), good).toHaveLength(0)
})

test('finds art that is too big or not plain', () => {
  expect(artProblems('x'.repeat(80))).toHaveLength(0)
  expect(artProblems('x'.repeat(81))).toHaveLength(1)
  expect(artProblems(Array(17).fill('x').join('\n'))).toHaveLength(1)
  expect(artProblems('a\tb')).toHaveLength(1)
  expect(artProblems('a ')).toHaveLength(1)
})
