import { describe, expect, it } from 'vitest'
import { record } from './fixtures'
import { parseRecords, sessionRecord } from './session'

const accepts = (over: Record<string, unknown>) => sessionRecord.safeParse({ ...record(), ...over }).success

describe('sessionRecord', () => {
  it('accepts ids that are safe as file names only', () => {
    expect(accepts({ nativeId: '3f0c9c1e-1c1b-4a52-9e3c-0a8f6b1f2d3e' })).toBe(true)
    for (const nativeId of ['a/b', '..', '.', '', 'x'.repeat(201)]) expect(accepts({ nativeId }), nativeId).toBe(false)
  })

  it('refuses two threads with one id', () => {
    const thread = { id: 't', kind: 'tools', label: 'Tools', running: false }
    expect(accepts({ threads: [thread] })).toBe(true)
    expect(accepts({ threads: [thread, { ...thread, kind: 'files' }] })).toBe(false)
  })

  it('refuses badges that are long or lower case', () => {
    expect(accepts({ badges: ['PROJECT 2'] })).toBe(true)
    expect(accepts({ badges: ['project'] })).toBe(false)
    expect(accepts({ badges: ['THIRTEEN CHAR'] })).toBe(false)
  })
})

describe('continueCommand', () => {
  it('is one line, so that pasting it runs nothing early', () => {
    expect(accepts({ continueCommand: "cd '/a b' && agent --resume 1" })).toBe(true)
    for (const continueCommand of ['', 'one\ntwo', 'a\u001b[201~b']) expect(accepts({ continueCommand })).toBe(false)
  })
})

describe('parseRecords', () => {
  it('keeps the valid ones and says what was wrong with the rest', () => {
    const result = parseRecords([record(), { nativeId: 'x' }])
    expect(result).toMatchObject({ records: [record()], rejected: 1 })
    expect(result.problems[0]).toContain('x: createdAt')
  })

  it('keeps the later of two with one id', () => {
    const later = record({ title: 'Later' })
    expect(parseRecords([record(), later])).toMatchObject({ records: [later], rejected: 1 })
  })
})

describe('tokens by day', () => {
  const valid = (day: object) => sessionRecord.safeParse({ ...record(), daily: [{ date: '2026-01-01', ...day }] }).success
  it('takes input and output, or a rough total, but not both or neither', () => {
    expect(valid({ inputTokens: 1, outputTokens: 2 })).toBe(true)
    expect(valid({ totalTokens: 3, estimated: true })).toBe(true)
    expect(valid({ totalTokens: 3 })).toBe(false)
    expect(valid({ inputTokens: 1 })).toBe(false)
    expect(valid({})).toBe(false)
    expect(valid({ inputTokens: 1, outputTokens: 2, totalTokens: 3, estimated: true })).toBe(false)
  })
})
