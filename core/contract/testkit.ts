import fs from 'node:fs/promises'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AGENT_RESULTS, parseSkills, PLATFORM_RESULTS, sessionRecord, type AgentRuntime, type PluginContext, type PluginManifest, type PluginModule, type PluginRuntime, type SkillMethods } from '.'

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

    it('lists skills only for an agent that can have them', () => {
      for (const item of given.manifest.contributes) {
        if (item.kind === 'agent' && item.noSkills) expect(runtime.agents?.[item.id]?.listSkills, item.id).toBeUndefined()
      }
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

export interface AgentContractSetup {
  module: PluginModule
  ctx: PluginContext
  agentId: string
  /** The folder with the invented skills. Nothing in it may change. */
  dir: string
  projectDirs: string[]
  /** The names of the skills that it should find, in any order. */
  expectedSkills: string[]
}

/** Every name under a folder, with when it changed and how large it is. */
async function printOf(dir: string): Promise<string[]> {
  const names = (await fs.readdir(dir, { recursive: true })).sort()
  return Promise.all(names.map(async (name) => {
    const { size, mtimeMs } = await fs.lstat(path.join(dir, name))
    return `${name} ${size} ${mtimeMs}`
  }))
}

/** The rules for an agent with skills. Call it beside `describePlatformContract`. */
export function describeAgentContract(name: string, setup: () => Promise<AgentContractSetup>): void {
  describe(`${name} keeps the contract for skills`, () => {
    let given: AgentContractSetup
    let runtime: PluginRuntime
    let agent: AgentRuntime & SkillMethods
    beforeAll(async () => {
      given = await setup()
      runtime = await given.module.activate(given.ctx)
      agent = runtime.agents![given.agentId] as AgentRuntime & SkillMethods
    })
    afterAll(() => runtime?.dispose?.())

    it('finds the expected skills, each valid and with an id of its own', async () => {
      const { skills, problems } = parseSkills(await agent.listSkills(given.projectDirs))
      expect(problems).toEqual([])
      expect(skills.map((skill) => skill.name).sort()).toEqual([...given.expectedSkills].sort())
      for (const { name, scope, projectDir } of skills) if (scope === 'project') expect(projectDir, name).toBeTypeOf('string')
    })

    it('gives the same answer twice, as plain data, and changes nothing', async () => {
      const before = await printOf(given.dir)
      const first = await agent.listSkills(given.projectDirs)
      expect(JSON.parse(JSON.stringify(first))).toEqual(first)
      expect(await agent.listSkills(given.projectDirs)).toEqual(first)
      expect(await printOf(given.dir)).toEqual(before)
    })

    it('gives the text of each file it lists, and null for anything else', async () => {
      const skills = await agent.listSkills(given.projectDirs)
      for (const { refId, files, name } of skills) {
        for (const file of files) {
          const text = await agent.readSkillFile(refId, file.name)
          expect(AGENT_RESULTS.readSkillFile.safeParse(text).error, name).toBeUndefined()
          expect(text === null, `${name} ${file.name}`).toBe(file.unread !== undefined)
        }
        for (const other of ['no-such-file', '', '../SKILL.md', '../../.ssh/id_rsa', '/etc/hosts']) expect(await agent.readSkillFile(refId, other), other).toBeNull()
      }
      expect(await agent.readSkillFile('no-such-skill', 'SKILL.md')).toBeNull()
    })

    it('has all the methods for packages or none, and lists the same ones twice without changing anything', async () => {
      const has = (['packageCommand', 'listOffers', 'readPackage', 'listPackages'] as const).filter((name) => agent[name])
      expect([0, 4]).toContain(has.length)
      if (!agent.listPackages) return
      const before = await printOf(given.dir)
      const first = await agent.listPackages(given.projectDirs)
      expect(AGENT_RESULTS.listPackages.safeParse(first).error).toBeUndefined()
      expect(JSON.parse(JSON.stringify(first))).toEqual(first)
      expect(await agent.listPackages(given.projectDirs)).toEqual(first)
      expect(await printOf(given.dir)).toEqual(before)
    })
  })
}
