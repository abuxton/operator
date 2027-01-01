import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, it, vi } from 'vitest'
import { openConfig, SETTLE_WRITES_MS } from './config-store'

// A watcher that isn't listening yet, as on macOS for a moment after it starts.
vi.mock('node:fs', async (original) => ({ ...await original<typeof import('node:fs')>(), watch: () => ({ on: () => undefined, close: () => undefined }) }))

it('sees an edit made just after the start, which the system does not report', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'operator-'))
  await writeFile(path.join(dir, 'config.json'), '{ "glow": 5 }')
  // The clock waits for the edit, which can take longer than the moment itself on a busy computer.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const store = await openConfig(dir)
  await writeFile(path.join(dir, 'config.json'), '{ "glow": 7 }')
  vi.advanceTimersByTime(SETTLE_WRITES_MS)
  vi.useRealTimers()
  await expect.poll(() => store.get().glow).toBe(7)
  store.close()
  await rm(dir, { recursive: true })
})
