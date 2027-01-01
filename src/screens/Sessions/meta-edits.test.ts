import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ActionResult } from '../../../core/contract'
import { EMPTY_META, type SessionMeta } from '../../../core/merge'
import { createMetaEdits } from './meta-edits'

const OK: ActionResult = { ok: true }
const setUp = () => {
  const save = vi.fn<(key: string, patch: Partial<SessionMeta>) => Promise<ActionResult>>(async () => OK)
  return { save, edits: createMetaEdits(save) }
}
const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms)

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

it('saves notes half a second after typing stops', async () => {
  const { save, edits } = setUp()
  edits.type('a', 'h')
  await wait(400)
  edits.type('a', 'hi')
  await wait(400)
  expect(save).not.toHaveBeenCalled()
  await wait(100)
  expect(save.mock.calls).toEqual([['a', { notes: 'hi' }]])
})

it('saves a note to the session it was typed in when another is opened at once', async () => {
  const { save, edits } = setUp()
  edits.type('a', 'for a')
  edits.flush('a')
  edits.type('b', 'for b')
  edits.flush('b')
  await wait(1000)
  expect(save.mock.calls).toEqual([['a', { notes: 'for a' }], ['b', { notes: 'for b' }]])
})

it('shows a change until the session list has it', async () => {
  const { edits } = setUp()
  edits.change('a', { tags: ['x'] })
  edits.change('a', { tags: ['x', 'y'] })
  edits.settle('a', { ...EMPTY_META, tags: ['x', 'y'] })
  // Not while it is being saved.
  expect(edits.get('a')?.patch).toEqual({ tags: ['x', 'y'] })
  await wait()
  edits.settle('a', { ...EMPTY_META, tags: ['x'] })
  expect(edits.get('a')?.patch).toEqual({ tags: ['x', 'y'] })
  edits.settle('a', { ...EMPTY_META, tags: ['x', 'y'] })
  expect(edits.get('a')).toBeUndefined()
})

it('forgets a cleared name once the list has none', async () => {
  const { edits } = setUp()
  edits.change('a', { title: '' })
  await wait()
  edits.settle('a', EMPTY_META)
  expect(edits.get('a')).toBeUndefined()
})

it('keeps the words of a note that could not be saved, and undoes anything else', async () => {
  const { save, edits } = setUp()
  save.mockResolvedValueOnce({ ok: false, error: 'damaged' }).mockRejectedValueOnce(new Error('gone'))
  edits.type('a', 'my words')
  edits.flush('a')
  await wait()
  expect(edits.get('a')).toEqual({ patch: { notes: 'my words' }, error: 'damaged' })
  edits.change('a', { pinned: true })
  await wait()
  expect(edits.get('a')).toEqual({ patch: { notes: 'my words' }, error: 'gone' })
})

it('says so when something changed', async () => {
  const { edits } = setUp()
  const listener = vi.fn()
  const stop = edits.subscribe(listener)
  edits.type('a', 'x')
  expect(listener).toHaveBeenCalledTimes(1)
  stop()
  edits.type('a', 'xy')
  expect(listener).toHaveBeenCalledTimes(1)
})

it('forgets everything about the sessions that were cleared, also what is still being typed', async () => {
  const { save, edits } = setUp()
  edits.type('demo:a', 'x')
  edits.change('demo:b', { pinned: true })
  edits.change('other:a', { pinned: true })
  await wait()
  save.mockClear()
  edits.forget('demo')
  await wait(1000)
  expect(save).not.toHaveBeenCalled()
  expect([edits.get('demo:a'), edits.get('demo:b')]).toEqual([undefined, undefined])
  expect(edits.get('other:a')).toBeDefined()
  edits.forget()
  expect(edits.get('other:a')).toBeUndefined()
})
