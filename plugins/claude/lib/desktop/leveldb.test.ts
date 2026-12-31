// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { levelDbFingerprint, readLevelDb, snappyUncompress } from './leveldb'
import { literalSnappy, log, table } from './leveldb-fixture'

let dir: string
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-leveldb-')) })
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))
const put = (name: string, content: Buffer) => fs.writeFileSync(path.join(dir, name), content)
const read = async () => Object.fromEntries([...await readLevelDb(dir)].map(([key, value]) => [key, value.toString()]))

describe('snappyUncompress', () => {
  it('expands literals and overlapping copies', () => {
    // "abc", then 6 bytes copied from 3 back.
    expect(snappyUncompress(Buffer.from([9, 0x08, 0x61, 0x62, 0x63, 0x09, 0x03])).toString()).toBe('abcabcabc')
  })

  it('handles long literals', () => {
    const text = Buffer.from('x'.repeat(1000))
    expect(snappyUncompress(literalSnappy(text)).equals(text)).toBe(true)
  })

  it('rejects a copy from before the start, a short stream and an absurd size', () => {
    expect(() => snappyUncompress(Buffer.from([4, 0x09, 0x05]))).toThrow()
    expect(() => snappyUncompress(Buffer.from([9, 0x08, 0x61, 0x62, 0x63]))).toThrow()
    expect(() => snappyUncompress(Buffer.from([0xff, 0xff, 0xff, 0xff, 0x0f, 0x00]))).toThrow()
  })
})

describe('readLevelDb', () => {
  it('keeps the newest version of each key across tables and the log, and honours deletes', async () => {
    put('000001.ldb', table([['a', 1, 'old'], ['b', 2, 'kept'], ['c', 3, 'gone']]))
    // The app may be half-way through writing the next record.
    put('000002.log', Buffer.concat([log(10, [['a', 'new'], ['c', null]]), Buffer.from([1, 2, 3, 4, 0xff, 0x7f, 1])]))
    expect(await read()).toEqual({ a: 'new', b: 'kept' })
  })

  it('reads compressed tables', async () => {
    put('000001.ldb', table([['a', 1, 'squeezed']], { compress: true }))
    expect(await read()).toEqual({ a: 'squeezed' })
  })

  it('skips a table cut short anywhere, and reads the others', async () => {
    const whole = table([['a', 1, 'one'], ['b', 2, 'two']])
    put('000002.ldb', table([['z', 3, 'fine']]))
    for (let length = 0; length < whole.length; length++) {
      put('000001.ldb', whole.subarray(0, length))
      expect(await read()).toMatchObject({ z: 'fine' })
    }
  })

  it('gives nothing for a missing folder', async () => {
    expect((await readLevelDb(path.join(dir, 'nowhere'))).size).toBe(0)
    expect(await levelDbFingerprint(path.join(dir, 'nowhere'))).toBeNull()
  })

  it('has a fingerprint that changes with the data', async () => {
    put('000001.ldb', table([['a', 1, 'one']]))
    put('LOCK', Buffer.alloc(0))
    const first = await levelDbFingerprint(dir)
    expect(await levelDbFingerprint(dir)).toBe(first)
    put('000002.log', log(2, [['a', 'two']]))
    expect(await levelDbFingerprint(dir)).not.toBe(first)
  })
})
