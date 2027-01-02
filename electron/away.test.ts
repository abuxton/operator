import { EventEmitter } from 'node:events'
import { expect, test, vi } from 'vitest'
import { watchAway } from './away'

function setUp(isLocked: () => Promise<boolean> = async () => false) {
  const computer = new EventEmitter()
  const windows = new EventEmitter()
  const onChange = vi.fn()
  return { computer, windows, onChange, isAway: watchAway({ computer, windows, isLocked, onChange }) }
}
const answered = () => new Promise((resolve) => setImmediate(resolve))

test('nobody can see the windows from locking to unlocking', () => {
  const { computer, onChange, isAway } = setUp()
  expect(isAway()).toBe(false)
  computer.emit('lock-screen')
  expect(isAway()).toBe(true)
  computer.emit('unlock-screen')
  expect(isAway()).toBe(false)
  expect(onChange).toHaveBeenCalledTimes(2)
})

test('a start behind the lock counts as away too', async () => {
  const { computer, onChange, isAway } = setUp(async () => true)
  await answered()
  expect(isAway()).toBe(true)
  expect(onChange).toHaveBeenCalledTimes(1)
  computer.emit('unlock-screen')
  expect(isAway()).toBe(false)
})

test('what happens while the computer is asked is newer than its answer', async () => {
  let answer: (locked: boolean) => void = () => {}
  const { computer, isAway } = setUp(() => new Promise((resolve) => { answer = resolve }))
  computer.emit('lock-screen')
  computer.emit('unlock-screen')
  answer(true)
  await answered()
  expect(isAway()).toBe(false)
})

test('a computer that gives no answer counts as unlocked', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const { isAway } = setUp(async () => { throw new Error('no such program') })
  await answered()
  expect(isAway()).toBe(false)
  expect(warn).toHaveBeenCalledOnce()
  warn.mockRestore()
})

test('says nothing when nothing changed', async () => {
  const { computer, windows, onChange } = setUp()
  windows.emit('browser-window-focus')
  await answered()
  computer.emit('unlock-screen')
  computer.emit('lock-screen')
  computer.emit('lock-screen')
  expect(onChange).toHaveBeenCalledTimes(1)
})

test('a window that gets the focus shows that someone is back, if the unlocking was missed', async () => {
  const { computer, windows, isAway } = setUp()
  computer.emit('lock-screen')
  windows.emit('browser-window-focus')
  await answered()
  expect(isAway()).toBe(false)
})

test('a window that gets the focus behind the lock, as at a start there, shows nothing', async () => {
  const { windows, isAway } = setUp(async () => true)
  await answered()
  windows.emit('browser-window-focus')
  await answered()
  expect(isAway()).toBe(true)
})
