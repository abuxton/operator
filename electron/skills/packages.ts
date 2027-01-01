import { mkdir, rm } from 'node:fs/promises'
import path from 'node:path'
import type { InstalledPackage, PackageAction, PackageContents, PackageOffer, PackageRequest, PackageStep, PluginManifest } from '../../core/contract'
import { reviewPackage } from '../../core/package-review'
import type { OpenedPackages, Package, PackageAgent, PackageChange, PackagePlan, PackageProgram, PackageUpdate, StagedPackage } from '../../core/packages'
import { GLOBAL } from '../../core/skills'
import { lastWords, parseSource, quoted } from '../../core/skills-cli'
import type { SkillStore } from '../skill-store'
import type { createSkills } from '../skills'
import { findProgram } from '../tools/find'
import { runTool } from '../tools/run'

interface Options {
  manifests: PluginManifest[]
  host: Pick<Parameters<typeof createSkills>[0]['host'], 'status' | 'callAgent'>
  skills: Pick<ReturnType<typeof createSkills>, 'known' | 'dirOf'>
  store: Pick<SkillStore, 'stateOf' | 'markReviewed'>
  /** What the person set for a platform. */
  settings(platformId: string): Record<string, unknown>
  /** A folder of Operator's own, for nothing else. */
  folder: string
  home: string
  find?: typeof findProgram
  run?: typeof runTool
}
interface Opened { agent: string; source: string; offers: PackageOffer[]; contents: Map<string, PackageContents>; stop: AbortController }
type Found = InstalledPackage & { agent: string; key: string }

const isInside = (root: string, target: string) => {
  const way = path.relative(root, target)
  return way !== '..' && !way.startsWith(`..${path.sep}`) && !path.isAbsolute(way)
}
const keyOf = (agent: string, { id, scope, projectDir = '' }: InstalledPackage) => `${agent}/${scope}/${projectDir}/${id}`
/** What a staged one is known by before it is installed anywhere. */
const asReviewable = (hash: string) => ({ folderId: `package:${hash}`, hash })

/** What the program said was wrong: in its JSON, or else beside it. */
function failure({ stdout, stderr }: { stdout: string; stderr: string }, program: string): string {
  const said = stdout.trim().split('\n').at(-1) ?? ''
  try {
    const { message } = JSON.parse(said)
    if (typeof message === 'string' && message) return lastWords(message)
  } catch { /* It said it in words. */ }
  return lastWords(stderr) || lastWords(stdout) || `${program} stopped without saying why`
}

/** Installs, updates and removes what people install for an agent, with the agent's own program. The plugin says what to run. Operator shows it, runs it, and compares what came with what was read. */
export function createPackages({ manifests, host, skills, store, settings, folder, home, find = findProgram, run = runTool }: Options) {
  const agents = new Map(manifests.flatMap((manifest) => manifest.contributes.flatMap((item) => (item.kind === 'agent' && item.packages ? [[item.id, { manifest, word: item.packages }] as const] : []))))
  const opened = new Map<string, Opened>()
  let listed = new Map<string, Found>()
  /** The newer version that was staged for an installed one. */
  const updates = new Map<string, { id: string; name: string }>()
  let last: Promise<unknown> = Promise.resolve()
  /** One at a time, because they write to the same files. */
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const mine = last.then(work, work)
    last = mine.catch(() => undefined)
    return mine
  }

  const manifestOf = (agent: string) => {
    const found = agents.get(agent)
    if (!found) throw new Error(`Operator can't install anything for ${agent}`)
    return found.manifest
  }
  const dirOf = (id: string) => path.join(folder, id)
  const openOne = (id: string): Opened => {
    const found = opened.get(id)
    if (!found) throw new Error('This source is no longer open')
    return found
  }
  const stagedOne = (id: string, name: string): PackageContents => {
    const found = openOne(id).contents.get(name)
    if (!found) throw new Error('It is no longer there')
    return found
  }
  const installedOne = (key: string) => {
    const found = listed.get(key)
    if (!found) throw new Error('It is no longer there')
    if (found.scope === 'other') throw new Error("Operator can't change this one")
    return { ...found, scope: found.scope }
  }

  async function programOf(agent: string, program: string): Promise<PackageProgram> {
    const { access, contributes } = manifestOf(agent)
    const allowed = access.runs?.find((each) => each.program === program)
    if (!allowed) throw new Error(`The plugin for ${agent} doesn't say that it uses ${program}, so Operator doesn't run it`)
    const { least, setting } = allowed
    const platform = setting && contributes.find((item) => item.kind === 'platform' && item.settings?.some(({ key }) => key === setting))
    const set = platform && settings(platform.id)[setting]
    return { ...await find(program, { set: typeof set === 'string' && set.trim() ? set.trim() : undefined, least, home }), program, least }
  }

  const stepsFor = (agent: string, action: PackageAction, request: PackageRequest): Promise<PackageStep[]> => host.callAgent(agent, 'packageCommand', [action, request])

  async function perform(agent: string, action: PackageAction, request: PackageRequest, signal?: AbortSignal): Promise<void> {
    const steps = await stepsFor(agent, action, request)
    const staging = action === 'open' || action === 'stage'
    // All of them are looked at before the first one runs.
    const programs = await Promise.all(steps.map(({ program }) => programOf(agent, program)))
    for (const [n, { program, args, env, cwd }] of steps.entries()) {
      const found = programs[n]
      if ('problem' in found) throw new Error(`Operator couldn't find ${program}${found.least ? ` ${found.least} or later` : ''}`)
      const result = await run({ program: found.path, args, env, cwd: cwd ?? (staging ? request.stagingDir! : home), signal })
      if (result.code !== 0) throw new Error(failure(result, program))
    }
  }

  const requestFor = (from: Partial<PackageRequest>): PackageRequest => ({ source: '', name: '', scope: 'user', ...from })
  const installRequest = (id: string, name: string, placeId: string): PackageRequest => {
    const projectDir = skills.dirOf(placeId)
    return requestFor({ source: openOne(id).source, name, stagingDir: dirOf(id), ...(projectDir ? { scope: 'project', projectDir } : {}) })
  }
  const installedRequest = ({ id, scope, projectDir, source = '' }: ReturnType<typeof installedOne>, more: Partial<PackageRequest> = {}) =>
    requestFor({ name: id, source, scope, ...(projectDir && { projectDir }), ...more })

  async function allOf(agent: string, more: string[] = []): Promise<Found[]> {
    const found = await host.callAgent(agent, 'listPackages', [[...new Set([...skills.known().dirs, ...more])]])
    return found.map((each) => ({ ...each, agent, key: keyOf(agent, each) }))
  }

  function toShow(contents: PackageContents): StagedPackage {
    const { name, version, description, hash, parts, brings, downloads, live, updatesItself, files } = contents
    return {
      name, version, description, hash, parts, brings, downloads, updatesItself, live: live ?? false,
      files, facts: reviewPackage(contents), reviewed: hash !== '' && store.stateOf(asReviewable(hash)) === 'reviewed',
    }
  }

  async function openSource(agent: string, source: string, id: string): Promise<Opened> {
    manifestOf(agent)
    const stop = new AbortController()
    const one: Opened = { agent, source, offers: [], contents: new Map(), stop }
    opened.set(id, one)
    try {
      await mkdir(dirOf(id), { recursive: true })
      await perform(agent, 'open', requestFor({ source, stagingDir: dirOf(id) }), stop.signal)
      one.offers = await host.callAgent(agent, 'listOffers', [dirOf(id)])
      stop.signal.throwIfAborted()
      return one
    } catch (error) {
      await close(id)
      throw error
    }
  }

  async function stage(id: string, name: string): Promise<StagedPackage> {
    const one = openOne(id)
    const offer = one.offers.find((each) => each.name === name)
    if (!offer) throw new Error('It is no longer there')
    if (offer.runsOnInstall) throw new Error(`Installing it runs a command on this computer, so Operator doesn't: ${offer.runsOnInstall}`)
    if (!one.contents.has(name)) {
      await perform(one.agent, 'stage', requestFor({ source: one.source, name, stagingDir: dirOf(id) }), one.stop.signal)
      const contents = await host.callAgent(one.agent, 'readPackage', [dirOf(id), name])
      if (!contents) throw new Error("It didn't arrive where it can be read")
      openOne(id).contents.set(name, contents)
    }
    return toShow(one.contents.get(name)!)
  }

  async function close(id: string): Promise<void> {
    opened.get(id)?.stop.abort()
    opened.delete(id)
    for (const [key, update] of updates) if (update.id === id) updates.delete(key)
    await rm(dirOf(id), { recursive: true, force: true })
  }

  function mayInstall({ hash, brings }: PackageContents) {
    if (!hash) throw new Error("It is too large for Operator to compare, so it can't tell whether you get what you read")
    if (brings.length) throw new Error(`It brings others with it that you haven't read: ${brings.join(', ')}`)
  }
  /** What was read stays known as read under its new name, so that a later change shows. */
  async function keepReviewed(key: string, hash: string) {
    if (store.stateOf(asReviewable(hash)) === 'reviewed') await store.markReviewed({ folderId: `package:${key}`, hash })
  }

  async function install(id: string, name: string, placeId: string): Promise<PackageChange> {
    const { agent } = openOne(id)
    const contents = stagedOne(id, name)
    mayInstall(contents)
    const request = installRequest(id, name, placeId)
    const { scope, projectDir } = request
    const here = (each: Found) => each.scope === scope && (each.projectDir === undefined ? scope === 'user' : projectDir !== undefined && path.resolve(each.projectDir) === path.resolve(projectDir))
    const before = (await allOf(agent, projectDir ? [projectDir] : [])).filter(here)
    if (before.some((each) => each.name === name)) throw new Error(`${name} is already installed there. Remove that one first, or update it.`)
    await perform(agent, 'install', request)
    const now = (await allOf(agent, projectDir ? [projectDir] : [])).filter(here)
    const added = now.find((each) => each.name === name)
    if (!added) throw new Error("It said that it was done, but it isn't there")
    if (added.hash !== contents.hash) {
      await perform(agent, 'remove', requestFor({ name: added.id, scope, projectDir }))
      return { state: 'undone', why: "What was installed isn't what you read: its source changed in between. Open it again to see what is new." }
    }
    await keepReviewed(added.key, added.hash)
    return { state: 'done' }
  }

  async function update(key: string): Promise<PackageChange> {
    const staged = updates.get(key)
    if (!staged) throw new Error('Read the new version first')
    const contents = stagedOne(staged.id, staged.name)
    mayInstall(contents)
    const one = installedOne(key)
    await perform(one.agent, 'update', installedRequest(one))
    const now = (await allOf(one.agent)).find((each) => each.key === key)
    if (now?.hash !== contents.hash) {
      if (now?.enabled) await perform(one.agent, 'disable', installedRequest(one))
      return { state: 'off', why: "What came isn't what you read: its source changed in between. The old version can't be put back, so this one is switched off. Remove it, or read it again and switch it on yourself." }
    }
    await keepReviewed(key, contents.hash)
    return { state: 'done' }
  }

  async function remove(key: string, deleteData: boolean): Promise<PackageChange> {
    const one = installedOne(key)
    await perform(one.agent, 'remove', installedRequest(one, { deleteData }))
    if ((await allOf(one.agent)).some((each) => each.key === key)) throw new Error('It said that it was done, but it is still there')
    return { state: 'done' }
  }

  return {
    /** Takes away what an earlier run left. */
    clear: () => rm(folder, { recursive: true, force: true }),

    /** The agents that are running and have packages. */
    agents: (): PackageAgent[] => {
      const status = host.status()
      return [...agents].flatMap(([agent, { word }]) => (status.some(({ kind, id, state, methods }) => kind === 'agent' && id === agent && state !== 'disabled' && methods.includes('packageCommand')) ? [{ agent, word }] : []))
    },
    /** The program that changes them for an agent. */
    async program(agent: string): Promise<PackageProgram> {
      const [first] = manifestOf(agent).access.runs ?? []
      if (!first) throw new Error(`The plugin for ${agent} names no program`)
      return programOf(agent, first.program)
    },

    /** Adds what the person named in a folder of its own. `id` names it from the start, so that it can be closed before it is here. */
    async open(agent: string, typed: string, id: string): Promise<OpenedPackages> {
      const source = parseSource(typed, home)
      if ('problem' in source) throw new Error(source.problem)
      if (source.kind === 'github' && source.source.startsWith('https:')) throw new Error('Name the whole repository, as owner/repo.')
      const { offers } = await openSource(agent, source.source, id)
      return { id, agent, source: source.source, offers }
    },
    stage,
    close,
    async markReviewed(id: string, name: string): Promise<void> { await store.markReviewed(asReviewable(stagedOne(id, name).hash)) },

    /** The commands for a change, as lines for a terminal. Nothing runs. */
    async plan(change: PackagePlan): Promise<string[]> {
      const [agent, action, request] = change.do === 'install'
        ? [openOne(change.id).agent, 'install', installRequest(change.id, change.name, change.placeId)] as const
        : [installedOne(change.key).agent, change.do, installedRequest(installedOne(change.key), change.do === 'remove' ? { deleteData: change.deleteData } : {})] as const
      return (await stepsFor(agent, action, request)).map(({ program, args }) => [program, ...args].map(quoted).join(' '))
    },
    change: (change: PackagePlan): Promise<PackageChange> => inTurn(() => (change.do === 'install' ? install(change.id, change.name, change.placeId)
      : change.do === 'update' ? update(change.key) : remove(change.key, change.deleteData))),

    /** Those that are installed, in the places that SKILLS lists. */
    async list(): Promise<Package[]> {
      const ready = host.status().filter(({ kind, id, state, methods }) => kind === 'agent' && agents.has(id) && state === 'ready' && methods.includes('listPackages'))
      const found = (await Promise.all(ready.map(({ id }) => allOf(id)))).flat()
      listed = new Map(found.map((each) => [each.key, each]))
      // One that was read before, whoever installed it.
      for (const { key, hash } of found) if (hash && store.stateOf({ folderId: `package:${key}`, hash }) === 'never') await keepReviewed(key, hash)
      const { places } = skills.known()
      return [...listed.values()].map(({ hash, ...each }) => {
        const { projectDir } = each
        const where = projectDir === undefined ? [GLOBAL] : places.filter(({ dir }) => isInside(dir, projectDir) || isInside(projectDir, dir)).map(({ id }) => id)
        return { ...each, places: where, review: store.stateOf({ folderId: `package:${each.key}`, hash }) }
      })
    },

    /** Fetches it again, and stages it if it has another version number. Only that makes the agent update it. */
    async check(key: string, id: string): Promise<PackageUpdate> {
      const one = installedOne(key)
      if (one.live) throw new Error('It is read where it is, so a change there counts at once and there is nothing to update')
      if (!one.source) throw new Error("Where it came from isn't known")
      await openSource(one.agent, one.source, id)
      const staged = await stage(id, one.name)
      if (staged.version === one.version) {
        await close(id)
        return { version: staged.version }
      }
      updates.set(key, { id, name: one.name })
      return { version: staged.version, staged }
    },
  }
}
export type Packages = ReturnType<typeof createPackages>
