import { mkdtemp, open, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { atomicWriteJson } from './atomic-json'

let dir: string
beforeEach(async () => { dir = await mkdtemp(path.join(tmpdir(), 'operator-')) })
afterEach(() => rm(dir, { recursive: true }))

it('leaves valid JSON and no temporary files when writes overlap', async () => {
  const file = path.join(dir, 'a.json')
  const big = (n: number) => ({ n, pad: 'x'.repeat(200_000) })
  await Promise.all([atomicWriteJson(file, big(1)), atomicWriteJson(file, big(2))])
  expect([1, 2]).toContain(JSON.parse(await readFile(file, 'utf8')).n)
  expect(await readdir(dir)).toEqual(['a.json'])
})

it('creates the folder', async () => {
  await atomicWriteJson(path.join(dir, 'new', 'a.json'), { ok: true })
  expect(await readdir(path.join(dir, 'new'))).toEqual(['a.json'])
})

it('cleans up when the write fails', async () => {
  const file = path.join(dir, 'taken')
  await atomicWriteJson(path.join(file, 'inside.json'), 1)
  await expect(atomicWriteJson(file, 2)).rejects.toThrow()
  expect(await readdir(dir)).toEqual(['taken'])
})

it('waits for a program that has the file open, because Windows refuses to replace it meanwhile', async () => {
  const file = path.join(dir, 'a.json')
  await atomicWriteJson(file, { n: 1 })
  const reader = await open(file)
  const closed = pause(200).then(() => reader.close())
  await Promise.all([atomicWriteJson(file, { n: 2 }), closed])
  expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ n: 2 })
  expect(await readdir(dir)).toEqual(['a.json'])
})
