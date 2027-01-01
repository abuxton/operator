import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { mergeLogs, parseLog } from './logs'

const file = fileURLToPath(new URL('../__fixtures__/logs/process-1767261600000-1111.log', import.meta.url))
const at = (minute: number) => `2026-01-01T10:0${minute}:00.000Z`

it('gives each figure to the session that was open, and drops those that belong to none', async () => {
  const found = (await parseLog(file, 0))!
  expect([...found.keys()]).toEqual(['old-logs'])
  expect(found.get('old-logs')).toEqual({
    samples: [
      { timestamp: at(2), tokens: 31211, limit: 128000 },
      { timestamp: at(3), tokens: 103680, limit: 128000 },
      { timestamp: at(6), tokens: 33280, limit: 128000 },
    ],
    compactions: [{
      timestamp: at(3), triggerUtilisation: 81, forced: false, messagesReplaced: 40, newMessages: 2, tokensSaved: 70000, summary: 'Halfway there',
    }],
  })
})

it('joins the logs of a session that was opened twice', async () => {
  const one = (await parseLog(file, 0))!
  expect(mergeLogs([one, one]).get('old-logs')!.samples).toHaveLength(6)
  // The parsed logs are kept between scans, so joining must not change them.
  expect(one.get('old-logs')!.samples).toHaveLength(3)
})

it('keeps a compaction that never finished', async () => {
  const lines = ['Registering foreground session: a', 'Context at 90% utilization (forced) - starting background compaction']
  const found = await parseLog('x', 0, async (_file, onLine) => { lines.forEach(onLine); return true })
  expect(found!.get('a')!.compactions).toEqual([{ timestamp: '1970-01-01T00:00:00.000Z', triggerUtilisation: 90, forced: true }])
})

it('gives null when a log could not be read to its end', async () => {
  expect(await parseLog('x', 0, async () => false)).toBeNull()
})
