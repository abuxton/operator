import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { About } from './About'

const shown = (ran?: { from: string; to: string; problem?: string }) => renderToStaticMarkup(
  <About status={{ version: '1.0.0', clone: true, brew: false, state: 'newest', ran }} checks locked={false} onChecks={() => {}} act={() => {}} />)

it('says how to go back after an update that worked, and only then', () => {
  expect(shown({ from: 'abc1234', to: 'def5678' })).toContain('git reset --keep abc1234 &amp;&amp; npm install --no-save')
  expect(shown({ from: 'abc1234', to: 'def5678', problem: 'No.' })).not.toContain('git reset')
  expect(shown()).not.toContain('git reset')
})

it.each([
  ['a clone', { clone: true, brew: false }, '>UPDATE<'],
  ['Homebrew', { clone: false, brew: true }, 'brew upgrade'],
  ['a download', { clone: false, brew: false }, 'GET 2.0.0'],
])('shows %s its own way to update, and no other', (_, kind, own) => {
  const about = (state: 'newer' | 'newest') => renderToStaticMarkup(
    <About status={{ version: '1.0.0', ...kind, state, latest: state === 'newer' ? { version: '2.0.0', url: 'https://github.com/abuxton/operator/releases/tag/v2.0.0' } : undefined }}
      checks locked={false} onChecks={() => {}} act={() => {}} />)
  expect(['>UPDATE<', 'brew upgrade', 'GET 2.0.0'].filter((way) => about('newer').includes(way))).toEqual([own])
  expect(about('newest')).not.toContain('brew upgrade')
})
