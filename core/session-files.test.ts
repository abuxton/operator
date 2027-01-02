// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { detectFolder, FileCache, forEachLine, isoTime, isPidAlive, mapWithConcurrency } from './session-files'

const DEAD_PID = 2 ** 22 + 12345
let tmp: string
beforeEach(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-session-files-')) })
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }))

describe('isPidAlive', () => {
  it('is true for this process and false for a pid that does not exist', () => {
    expect(isPidAlive(process.pid)).toBe(true)
    expect(isPidAlive(DEAD_PID)).toBe(false)
  })
})

describe('forEachLine', () => {
  it('says whether the whole file was read', async () => {
    const file = path.join(tmp, 'a.txt')
    fs.writeFileSync(file, 'one\ntwo')
    const lines: string[] = []
    expect(await forEachLine(file, (line) => lines.push(line))).toBe(true)
    expect(lines).toEqual(['one', 'two'])
    expect(await forEachLine(path.join(tmp, 'missing'), () => {})).toBe(false)
  })
})

describe('mapWithConcurrency', () => {
  it('keeps the order and the limit', async () => {
    let busy = 0
    let most = 0
    const doubled = await mapWithConcurrency([3, 1, 2, 5, 4], 2, async (n) => {
      most = Math.max(most, ++busy)
      await new Promise((resolve) => setTimeout(resolve, n))
      busy--
      return n * 2
    })
    expect(doubled).toEqual([6, 2, 4, 10, 8])
    expect(most).toBe(2)
  })
})

describe('FileCache', () => {
  const parse = () => vi.fn(async (file: string): Promise<string | null> => fs.readFileSync(file, 'utf8'))

  it('reads a file again only when it changed', async () => {
    const file = path.join(tmp, 'a')
    fs.writeFileSync(file, 'one')
    const cache = new FileCache()
    const read = parse()
    expect(await cache.read(file, read)).toMatchObject({ value: 'one', failed: false })
    await cache.read(file, read)
    expect(read).toHaveBeenCalledTimes(1)
    fs.writeFileSync(file, 'longer')
    expect(await cache.read(file, read)).toMatchObject({ value: 'longer', failed: false })
  })

  it('keeps what it knew when a read fails, and tries again', async () => {
    const file = path.join(tmp, 'a')
    fs.writeFileSync(file, 'one')
    const cache = new FileCache()
    await cache.read(file, parse())
    fs.writeFileSync(file, 'longer')
    expect(await cache.read(file, async () => null)).toMatchObject({ value: 'one', failed: true })
    expect(await cache.read(file, parse())).toMatchObject({ value: 'longer', failed: false })
  })

  it('forgets a file that is gone, and one that nobody asked for', async () => {
    const file = path.join(tmp, 'a')
    fs.writeFileSync(file, 'one')
    const cache = new FileCache()
    const read = parse()
    await cache.read(file, read)
    cache.sweep()
    await cache.read(file, read)
    expect(read).toHaveBeenCalledTimes(1)
    cache.sweep()
    cache.sweep()
    await cache.read(file, read)
    expect(read).toHaveBeenCalledTimes(2)
    fs.rmSync(file)
    expect(await cache.read(file, read)).toEqual({ failed: false })
  })
})

describe('detectFolder', () => {
  it('needs only one of the folders that an agent keeps sessions in', async () => {
    const [one, other] = ['one', 'other'].map((name) => path.join(tmp, name))
    fs.mkdirSync(other)
    expect(await detectFolder(tmp, one, other)).toEqual({ available: true })
  })

  it('tells an agent that isn’t there from one without sessions', async () => {
    const sessions = path.join(tmp, 'agent', 'sessions')
    expect(await detectFolder(path.join(tmp, 'agent'), sessions)).toMatchObject({ available: false, problem: 'not-installed' })
    fs.mkdirSync(path.join(tmp, 'agent'))
    expect(await detectFolder(path.join(tmp, 'agent'), sessions)).toMatchObject({ available: false, problem: 'no-data' })
    fs.mkdirSync(sessions)
    expect(await detectFolder(path.join(tmp, 'agent'), sessions)).toEqual({ available: true })
  })
})

it('takes only real times', () => {
  expect(isoTime('2027-01-02T10:00:00+01:00')).toBe('2027-01-02T09:00:00.000Z')
  expect([isoTime('soon'), isoTime(5), isoTime(undefined)]).toEqual([undefined, undefined, undefined])
})
