import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { STAGE_LIMIT_MS } from '../../core/staging'
import { ToolError } from '../tools/run'
import { createStager } from './stage'

let folder = ''
beforeAll(async () => { folder = await mkdtemp(path.join(tmpdir(), 'operator-stage-')) })
afterAll(() => rm(folder, { recursive: true, force: true }))

it('says in plain words that fetching took too long, and leaves nothing behind', async () => {
  const run = vi.fn(async () => { throw new ToolError('time', 'npx took longer than 120 seconds') })
  const stager = createStager({ cli: { run }, folder, store: { stateOf: () => 'never', markReviewed: async () => {} } })
  await expect(stager.stage({ kind: 'github', source: 'harbour/kit' })).rejects.toThrow('harbour/kit didn’t arrive within 2 minutes, so Operator stopped.')
  expect(run).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ timeoutMs: STAGE_LIMIT_MS }))
  expect(await readdir(folder)).toEqual([])
})
