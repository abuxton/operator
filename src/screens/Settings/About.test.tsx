import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { About } from './About'

const shown = (ran?: { from: string; to: string; problem?: string }) => renderToStaticMarkup(
  <About status={{ version: '1.0.0', clone: true, state: 'newest', ran }} checks locked={false} onChecks={() => {}} act={() => {}} />)

it('says how to go back after an update that worked, and only then', () => {
  expect(shown({ from: 'abc1234', to: 'def5678' })).toContain('git reset --keep abc1234 &amp;&amp; npm install --no-save')
  expect(shown({ from: 'abc1234', to: 'def5678', problem: 'No.' })).not.toContain('git reset')
  expect(shown()).not.toContain('git reset')
})
