import { describe, expect, it } from 'vitest'
import { addTags, cleanMeta } from './session-meta'

describe('cleanMeta', () => {
  it('trims tags, drops empty ones, and keeps the first of two that differ only in case', () => {
    expect(cleanMeta({ tags: [' a ', 'A', '', 'two\n words'] })).toEqual({ tags: ['a', 'two words'] })
  })

  it('puts a title on one line, and drops one that is empty', () => {
    expect(cleanMeta({ title: '  one\n\ttwo ' })).toEqual({ title: 'one two' })
    const cleared = cleanMeta({ title: '  ' })
    expect(cleared).toHaveProperty('title', undefined)
  })

  it('leaves notes as they were typed, and adds nothing that was not given', () => {
    expect(cleanMeta({ notes: ' a\n\n' })).toEqual({ notes: ' a\n\n' })
    expect(Object.keys(cleanMeta({ pinned: true, tags: undefined, notes: undefined }))).toEqual(['pinned'])
  })

  it.each([
    [{ tags: ['x'.repeat(51)] }, '50'],
    [{ tags: Array.from({ length: 31 }, (_, n) => `t${n}`) }, '30'],
    [{ title: 'x'.repeat(1001) }, '1,000'],
    [{ notes: 'x'.repeat(100_001) }, '100,000'],
  ])('says which limit was passed %#', (patch, limit) => {
    expect(() => cleanMeta(patch)).toThrow(limit)
  })

  it('allows exactly the limits', () => {
    const most = { tags: Array.from({ length: 30 }, (_, n) => `${n}`.padEnd(50, 'x')), title: 'x'.repeat(1000), notes: 'x'.repeat(100_000) }
    expect(cleanMeta(most)).toEqual(most)
  })
})

it('adds tags separated by commas to the ones there are', () => {
  expect(addTags(['a'], 'b, A ,c')).toEqual(['a', 'b', 'c'])
})
