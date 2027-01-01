import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { PLATFORM_RESULTS, sessionRecord, type PluginContext, type PluginManifest, type PluginModule, type PluginRuntime } from '.'

export interface ContractSetup {
  manifest: PluginManifest
  module: PluginModule
  ctx: PluginContext
  /** Native ids that the package's platforms should find between them, in any order. */
  expectedIds: string[]
}

/** The rules every plugin package must keep. Call it in a Vitest file with fixtures of your own. */
export function describePlatformContract(name: string, setup: () => Promise<ContractSetup>): void {
  describe(`${name} keeps the plugin contract`, () => {
    let given: ContractSetup
    let runtime: PluginRuntime
    beforeAll(async () => {
      given = await setup()
      runtime = await given.module.activate(given.ctx)
    })
    afterAll(async () => { await expect(Promise.resolve(runtime?.dispose?.())).resolves.toBeUndefined() })

    const platforms = () => Object.entries(runtime.platforms)
    const scans = () => Promise.all(platforms().map(async ([id, platform]) => ({ id, records: await platform.scan?.() ?? [] })))

    it('provides the platforms in its manifest, each with scan or annotate', () => {
      const promised = given.manifest.contributes.filter(({ kind }) => kind === 'platform').map(({ id }) => id)
      expect(Object.keys(runtime.platforms).sort()).toEqual(promised.sort())
      for (const [id, platform] of platforms()) expect(platform.scan ?? platform.annotate, id).toBeTypeOf('function')
    })

    it('detects without throwing', async () => {
      for (const [id, platform] of platforms()) {
        expect(PLATFORM_RESULTS.detect.safeParse(await platform.detect()).error, id).toBeUndefined()
      }
    })

    it('finds the expected sessions, each valid and each once per platform', async () => {
      const found = await scans()
      for (const { id, records } of found) {
        for (const record of records) expect(sessionRecord.safeParse(record).error, `${id} ${record.nativeId}`).toBeUndefined()
        expect(new Set(records.map(({ nativeId }) => nativeId)).size, id).toBe(records.length)
      }
      const ids = new Set(found.flatMap(({ records }) => records.map(({ nativeId }) => nativeId)))
      expect([...ids].sort()).toEqual([...given.expectedIds].sort())
    })

    it('gives the same answer twice, as plain data', async () => {
      const first = await scans()
      expect(structuredClone(first)).toEqual(first)
      expect(JSON.parse(JSON.stringify(first))).toEqual(first)
      expect(await scans()).toEqual(first)
    })

    it('annotates with valid data', async () => {
      for (const [id, platform] of platforms()) {
        if (!platform.annotate) continue
        const notes = await platform.annotate([...given.expectedIds, 'no-such-session'])
        expect(PLATFORM_RESULTS.annotate.safeParse(notes).error, id).toBeUndefined()
      }
    })

    it('gives detail for its own sessions and null for others', async () => {
      for (const [id, platform] of platforms()) {
        if (!platform.detail) continue
        expect(await platform.detail('no-such-session'), id).toBeNull()
        for (const { nativeId } of await platform.scan?.() ?? []) {
          const detail = await platform.detail(nativeId)
          expect(detail, `${id} ${nativeId}`).not.toBeNull()
          expect(PLATFORM_RESULTS.detail.safeParse(detail).error, `${id} ${nativeId}`).toBeUndefined()
        }
      }
    })
  })
}
