import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, it, vi } from 'vitest'
import { openConfig } from './config-store'

// A watcher that isn't listening yet, as on macOS for a moment after it starts.
vi.mock('node:fs', async (original) => ({ ...await original<typeof import('node:fs')>(), watch: () => ({ on: () => undefined, close: () => undefined }) }))

it('sees an edit made just after the start, which the system does not report', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'operator-'))
  await writeFile(path.join(dir, 'config.json'), '{ "glow": 5 }')
  const store = await openConfig(dir)
  await writeFile(path.join(dir, 'config.json'), '{ "glow": 7 }')
  await expect.poll(() => store.get().glow).toBe(7)
  store.close()
  await rm(dir, { recursive: true })
})
