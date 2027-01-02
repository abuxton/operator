import { EventEmitter } from 'node:events'
import { expect, test, vi } from 'vitest'
import { watchAway } from './away'

function setUp() {
  const computer = new EventEmitter()
  const windows = new EventEmitter()
  const onChange = vi.fn()
  return { computer, windows, onChange, isAway: watchAway({ computer, windows, onChange }) }
}

test('nobody can see the windows from locking to unlocking', () => {
  const { computer, onChange, isAway } = setUp()
  expect(isAway()).toBe(false)
  computer.emit('lock-screen')
  expect(isAway()).toBe(true)
  computer.emit('unlock-screen')
  expect(isAway()).toBe(false)
  expect(onChange).toHaveBeenCalledTimes(2)
})

test('says nothing when nothing changed', () => {
  const { computer, windows, onChange } = setUp()
  windows.emit('browser-window-focus')
  computer.emit('unlock-screen')
  computer.emit('lock-screen')
  computer.emit('lock-screen')
  expect(onChange).toHaveBeenCalledTimes(1)
})

test('a window that is used shows that someone is back, even if the unlocking was missed', () => {
  const { computer, windows, isAway } = setUp()
  computer.emit('lock-screen')
  windows.emit('browser-window-focus')
  expect(isAway()).toBe(false)
})
