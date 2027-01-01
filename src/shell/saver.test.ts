import { expect, it } from 'vitest'
import { createSaver } from './saver'

it('saves one change at a time, joining those that arrive meanwhile', async () => {
  const saved: object[] = []
  const finish: ((value?: unknown) => void)[] = []
  const save = createSaver<{ glow?: number; rain?: boolean }>((patch) => {
    saved.push(patch)
    return new Promise((resolve) => finish.push(resolve))
  })
  const first = save({ glow: 1 })
  await new Promise((resolve) => setTimeout(resolve))
  const second = save({ glow: 2 })
  const third = save({ rain: false })
  await new Promise((resolve) => setTimeout(resolve))
  expect(saved).toEqual([{ glow: 1 }])
  finish[0]()
  await first
  await new Promise((resolve) => setTimeout(resolve))
  expect(saved).toEqual([{ glow: 1 }, { glow: 2, rain: false }])
  finish[1]()
  await Promise.all([second, third])
})

it('reports a failure to the changes it lost, and carries on', async () => {
  let broken = true
  const save = createSaver<{ glow?: number }>(async () => { if (broken) throw new Error('disk full') })
  await expect(save({ glow: 1 })).rejects.toThrow('disk full')
  broken = false
  await expect(save({ glow: 2 })).resolves.toBeUndefined()
})
