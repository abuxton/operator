import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GrowingFiles } from './growing-files'
import { forEachLine } from './session-files'

let tmp: string
let file: string
beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-growing-'))
  file = path.join(tmp, 'a.jsonl')
})
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }))

const line = (n: number) => `${JSON.stringify({ n, text: 'é\u2028…' })}\n`

/** Keeps the numbers of its lines, and says how many lines were handed out in all. */
function reading(files = new GrowingFiles()) {
  const handed = vi.fn()
  const read = () => files.read(file, () => {
    const seen: number[] = []
    return { line: (text) => { handed(); try { seen.push(JSON.parse(text).n) } catch { /* half a line */ } }, result: () => [...seen] }
  })
  return { files, handed, read }
}

describe('GrowingFiles', () => {
  it('goes on from where it stopped', async () => {
    const { read, handed } = reading()
    fs.writeFileSync(file, line(1) + line(2))
    expect(await read()).toEqual([1, 2])
    fs.appendFileSync(file, line(3))
    expect(await read()).toEqual([1, 2, 3])
    expect(await read()).toEqual([1, 2, 3])
    expect(handed).toHaveBeenCalledTimes(3)
  })

  it('waits for the rest of a line that is being written', async () => {
    const { read, handed } = reading()
    const [start, end] = [line(2).slice(0, 7), line(2).slice(7)]
    fs.writeFileSync(file, line(1) + start)
    expect(await read()).toEqual([1])
    fs.appendFileSync(file, end + line(3))
    expect(await read()).toEqual([1, 2, 3])
    expect(handed).toHaveBeenCalledTimes(3)
  })

  it('counts a last line without an end, once', async () => {
    const { read } = reading()
    fs.writeFileSync(file, line(1) + line(2).trimEnd())
    expect(await read()).toEqual([1, 2])
    fs.appendFileSync(file, `\n${line(3)}`)
    expect(await read()).toEqual([1, 2, 3])
  })

  it('begins again when what it has read is no longer there', async () => {
    const { read } = reading()
    fs.writeFileSync(file, line(1) + line(2) + line(3))
    await read()
    fs.writeFileSync(file, line(4))
    expect(await read()).toEqual([4])
    // A line in the middle went, and as much was added.
    fs.writeFileSync(file, line(4) + line(5) + line(6))
    await read()
    fs.writeFileSync(file, line(4) + line(6) + line(7) + line(8))
    expect(await read()).toEqual([4, 6, 7, 8])
  })

  it('begins again after a failed read, and never counts a line twice', async () => {
    let fails = false
    const { read } = reading(new GrowingFiles((name, onLine, from) => forEachLine(name, onLine, from).then((whole) => whole && !fails)))
    fs.writeFileSync(file, line(1))
    await read()
    fs.appendFileSync(file, line(2))
    fails = true
    expect(await read()).toBeNull()
    fails = false
    expect(await read()).toEqual([1, 2])
  })

  it('takes turns when it is asked twice at once', async () => {
    const { read } = reading()
    fs.writeFileSync(file, line(1))
    await read()
    fs.appendFileSync(file, line(2))
    expect(await Promise.all([read(), read()])).toEqual([[1, 2], [1, 2]])
  })

  it('keeps nothing of a file that has not changed for a while', async () => {
    const { files, read, handed } = reading()
    fs.writeFileSync(file, line(1))
    await read()
    files.sweep()
    await read()
    expect(handed).toHaveBeenCalledTimes(1)
    files.sweep(Date.now() + 11 * 60_000)
    await read()
    expect(handed).toHaveBeenCalledTimes(2)
    const old = new Date(Date.now() - 3_600_000)
    fs.utimesSync(file, old, old)
    files.sweep(Date.now() + 11 * 60_000)
    await read()
    await read()
    expect(handed).toHaveBeenCalledTimes(4)
  })

  it('gives null for a file that is gone', async () => {
    expect(await reading().read()).toBeNull()
  })
})
