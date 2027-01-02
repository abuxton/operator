import type { ActionResult, SessionDetail, SettingValues } from './contract'
import type { Session, SessionMeta } from './merge'
import type { History } from './history'
import type { MenuCommand, View } from './menu'
import type { PluginList } from './plugins'
import type { Visit } from './rabbit'
import type { OtherAgent } from './support'
import type { Settings, SettingsPatch } from './settings'
import type { SkillDetail, SkillList } from './skills'
import type { Changed, InstallPlan, Origin, UpdateCheck } from './installing'
import type { OpenedPackages, Package, PackageAgent, PackageChange, PackagePlan, PackageProgram, PackageUpdate, StagedPackage } from './packages'
import type { FoundSkill } from './skills-search'
import type { Staged } from './staging'
import type { FoundProgram } from './tools'

/** A session to open, and the part of its detail to go to. */
export interface SessionLink { key: string; anchor?: string }

/** A skill by its name in a session's record. In SKILLS it opens it, or goes to `session` if it isn't installed. In SESSIONS it shows those that used it. */
export interface SkillLink { skill: string; agent: string; pluginName?: string; session?: SessionLink }

/** What the person added to sessions: where it is, and how much for each agent that has any. */
export interface KeptNotes { folder: string; counts: { agent: string; sessions: number; damaged: number }[] }

/** The screens the rain is on. */
export interface Walls {
  /** How many displays there are. */
  screens: number
  /** Whether one of them has neither the main window nor a wall. */
  spare: boolean
  /** Ids of the open walls. */
  open: string[]
  /** Session key to the screen it is on: a wall's id, or `main`. */
  shares: Record<string, string>
}

/** The person's config.json, and what is wrong with it. */
export interface ConfigFileStatus {
  file: string
  /** Why nothing can be saved, in words. */
  locked?: string
  /** Single settings that are wrong or unknown, in words. */
  problems: string[]
}

export interface Release { version: string; url: string }

/** How an update of a clone went. Commits are short hashes. */
export interface UpdateRun { from: string; to: string; problem?: string }

/** This copy of Operator, and whether there is a newer one. */
export interface UpdateStatus {
  version: string
  /** The commit, and the branch if there is one. Not for a release. */
  build?: string
  /** Whether it runs from a clone, which is updated with git, or was installed. */
  clone: boolean
  /** Whether Homebrew installed it, which then also brings new versions. Never together with `clone`. */
  brew: boolean
  /** `unknown` until the first check, and while checking is off. `failed` when GitHub couldn't be asked. */
  state: 'unknown' | 'newest' | 'newer' | 'failed'
  /** With `newer`. */
  latest?: Release
  /** The update that started this copy, if one did. */
  ran?: UpdateRun
}

interface Calls {
  app: {
    platform(): Promise<string>
    version(): Promise<string>
    /** Opens an https link in the default browser. */
    openExternal(url: string): Promise<void>
    /** Opens the licences of the code and fonts that Operator contains. */
    openNotices(): Promise<void>
    /** What a menu asked the main window to do, once. */
    takeCommand(): Promise<MenuCommand | null>
  }
  window: {
    minimize(): Promise<void>
    maximize(): Promise<void>
    close(): Promise<void>
    /** Says there is something to see, which shows the window at launch. */
    ready(): Promise<void>
    /** Says what the main window shows now, as far as it changed. */
    showing(view: Partial<View>): Promise<void>
    /** Whether the computer is locked, so that nobody can see the windows. */
    isAway(): Promise<boolean>
  }
  settings: {
    get(): Promise<Settings>
    /** Saves a change and returns the settings as they are now. */
    set(patch: SettingsPatch): Promise<Settings>
  }
  config: {
    status(): Promise<ConfigFileStatus>
    /** Opens the file, or the list of defaults, in the person's own editor. */
    open(which: 'config' | 'defaults'): Promise<void>
    /** Goes back to every default, and keeps the old file beside the new one. */
    reset(): Promise<void>
    /** Asks for a folder in the system's own window. Null when the person changed their mind. */
    chooseFolder(): Promise<string | null>
    /** The folders in `autoTags` that aren't there now, as they are written. */
    missingFolders(): Promise<string[]>
  }
  updates: {
    status(): Promise<UpdateStatus>
    /** Asks GitHub now, whether or not checking by itself is on. */
    check(): Promise<UpdateStatus>
    /** Updates the clone: closes Operator, gets the new commits and starts it again. Gives the reason when it can't, and then nothing has changed. */
    updateClone(): Promise<{ problem?: string }>
  }
  walls: {
    get(): Promise<Walls>
    /** Opens a wall on every other screen, or closes them all. */
    setEnabled(on: boolean): Promise<void>
    close(id: string): Promise<void>
    /** Says a wall has something to see, which shows it. */
    ready(id: string): Promise<void>
    /** Opens a session in the main window, from a wall. */
    openSession(link: SessionLink): Promise<void>
    /** The session a wall asked to open, once. */
    takeLink(): Promise<SessionLink | null>
  }
  rabbit: {
    /** The session that the rabbit visits now, on whichever screen it is. */
    visit(): Promise<Visit | null>
  }
  sessions: {
    /** Every agent's sessions, latest activity first. */
    list(): Promise<Session[]>
    /** Null when the session is no longer there. */
    detail(key: string): Promise<SessionDetail | null>
    /** Scans now, and settles when every platform has answered. */
    refresh(): Promise<void>
    /** Changes some of the person's own tags, notes, pin and name for a session. */
    setMeta(key: string, patch: Partial<SessionMeta>): Promise<ActionResult>
    /** Hides a session from the list and the rain until it is used again, or shows it again. Its agent's files stay as they are. */
    setArchived(key: string, archived: boolean): Promise<ActionResult>
    /** Shows a session's folder in the system's file manager, or one of `filesModified` in its detail, by position. */
    reveal(key: string, fileIndex?: number): Promise<ActionResult>
    /** Whether the folder it ran in is no longer there. */
    folderGone(key: string): Promise<boolean>
  }
  notes: {
    get(): Promise<KeptNotes>
    /** Opens the folder they are in. */
    show(): Promise<void>
    /** Deletes the tags, notes, pins and names of one agent's sessions, or of all. What was archived shows again. */
    clear(agent?: string): Promise<void>
  }
  history: {
    /** The numbers Operator kept of sessions that are no longer on disk. */
    get(): Promise<History>
    /** Forgets them, and begins to count again. */
    clear(): Promise<void>
  }
  skills: {
    /** Looks for `npx`, which installs skills. */
    program(): Promise<FoundProgram>
    /** Asks skills.sh for skills, with these words and nothing else. */
    search(words: string): Promise<FoundSkill[]>
    /** The agents that skills can be installed for. */
    installable(): Promise<string[]>
    /** Fetches a collection into a folder where no agent looks. `id` is a name of the window's own for it. */
    open(source: string, id: string): Promise<Staged>
    openDetail(id: string, skillId: string): Promise<SkillDetail>
    markOpenReviewed(id: string, skillId: string): Promise<void>
    /** Stops fetching a collection, or takes it away. */
    close(id: string): Promise<void>
    plan(id: string, agents: string[], placeId: string): Promise<InstallPlan>
    /** What `install` runs, as a line for a terminal. */
    command(id: string, skillIds: string[], agents: string[], placeId: string): Promise<string>
    install(id: string, skillIds: string[], agents: string[], placeId: string): Promise<Changed[]>
    /** Where an installed skill came from. */
    origin(key: string): Promise<Origin>
    checkUpdate(key: string): Promise<UpdateCheck>
    /** Updates a skill to the one that was fetched. */
    update(key: string, id: string): Promise<Changed>
    remove(key: string): Promise<void>
    /** Every agent's skills, and the places they can work in. Looks at the disk each time. */
    list(): Promise<SkillList>
    /** A skill's files as they are now, and what is worth reading in them. */
    detail(key: string): Promise<SkillDetail>
    /** Remembers that the person reviewed it as it was with this `hash`. */
    markReviewed(key: string, hash: string): Promise<void>
    /** Asks for a project's folder in the system's own window. */
    addProject(): Promise<void>
    /** Takes away a folder that the person added. */
    removeProject(placeId: string): Promise<void>
  }
  /** What people install for an agent with the agent's own program, such as its plugins. */
  packages: {
    /** The agents that have them. */
    agents(): Promise<PackageAgent[]>
    /** Looks for the program that changes them. */
    program(agent: string): Promise<PackageProgram>
    /** Adds a source in a folder where no agent looks, and lists what it has. `id` is a name of the window's own for it. */
    open(agent: string, source: string, id: string): Promise<OpenedPackages>
    /** Fetches one of them into that folder, to be read. */
    stage(id: string, name: string): Promise<StagedPackage>
    markReviewed(id: string, name: string): Promise<void>
    close(id: string): Promise<void>
    /** The commands for a change, as lines for a terminal. Nothing runs. */
    plan(change: PackagePlan): Promise<string[]>
    change(change: PackagePlan): Promise<PackageChange>
    /** Those that are installed, in the places of the last list of skills. */
    list(): Promise<Package[]>
    /** Looks for a version with another number, and stages it under `id`. */
    check(key: string, id: string): Promise<PackageUpdate>
  }
  plugins: {
    list(): Promise<PluginList>
    /** The agents without a plugin, those on this computer first. */
    others(): Promise<OtherAgent[]>
    /** Switches one agent or platform. */
    setEnabled(id: string, on: boolean): Promise<void>
    /** The text of a package's own document, which anyone may have written. Null when it has none that can be read. */
    document(packageId: string): Promise<string | null>
    /** Restarts a package. */
    retry(packageId: string): Promise<void>
    /** Saves some of a platform's settings and restarts its package. A folder can only be cleared, with ''. */
    saveSettings(platformId: string, values: SettingValues): Promise<void>
    /** Asks for a folder in the system's own window and saves it. */
    chooseFolder(platformId: string, key: string): Promise<void>
  }
}

/** Sent when there is something new to fetch. */
export const EVENTS = ['sessions.changed', 'plugins.changed', 'settings.changed', 'config.changed', 'updates.changed', 'walls.changed', 'rabbit.changed', 'link.changed', 'menu.chosen', 'away.changed'] as const
export type OperatorEvent = (typeof EVENTS)[number]

/** Everything the renderer can ask of the main process, as `window.operator`. */
export interface OperatorApi extends Calls {
  /** Listens until the returned function is called. */
  on(event: OperatorEvent, listener: () => void): () => void
}

type Method = (...args: never[]) => Promise<unknown>
type Methods = {
  [N in keyof Calls & string]: {
    [M in keyof Calls[N] & string as `${N}.${M}`]: Calls[N][M] extends Method ? Calls[N][M] : never
  }
}[keyof Calls & string]
type Merge<U> = (U extends unknown ? (value: U) => void : never) extends (value: infer All) => void ? All : never

/** Channel name to method, e.g. `'app.version'`. Derived, so the interface above is the only declaration. */
export type ChannelMap = Merge<Methods>
export type Channel = keyof ChannelMap

// The preload bridge needs the names at runtime. A missing or misspelt one is a type error.
const CHANNELS: Record<Channel, true> = {
  'app.platform': true,
  'app.version': true,
  'app.openExternal': true,
  'app.openNotices': true,
  'app.takeCommand': true,
  'window.minimize': true,
  'window.maximize': true,
  'window.close': true,
  'window.ready': true,
  'window.showing': true,
  'window.isAway': true,
  'settings.get': true,
  'settings.set': true,
  'config.status': true,
  'config.open': true,
  'config.reset': true,
  'config.chooseFolder': true,
  'config.missingFolders': true,
  'updates.status': true,
  'updates.check': true,
  'updates.updateClone': true,
  'walls.get': true,
  'walls.setEnabled': true,
  'walls.close': true,
  'walls.ready': true,
  'walls.openSession': true,
  'walls.takeLink': true,
  'rabbit.visit': true,
  'sessions.list': true,
  'sessions.detail': true,
  'sessions.refresh': true,
  'sessions.setMeta': true,
  'sessions.setArchived': true,
  'sessions.reveal': true,
  'sessions.folderGone': true,
  'notes.get': true,
  'notes.show': true,
  'notes.clear': true,
  'history.get': true,
  'history.clear': true,
  'skills.program': true,
  'skills.search': true,
  'skills.installable': true,
  'skills.open': true,
  'skills.openDetail': true,
  'skills.markOpenReviewed': true,
  'skills.close': true,
  'skills.plan': true,
  'skills.command': true,
  'skills.install': true,
  'skills.origin': true,
  'skills.checkUpdate': true,
  'skills.update': true,
  'skills.remove': true,
  'skills.list': true,
  'skills.detail': true,
  'skills.markReviewed': true,
  'skills.addProject': true,
  'skills.removeProject': true,
  'packages.agents': true,
  'packages.program': true,
  'packages.open': true,
  'packages.stage': true,
  'packages.markReviewed': true,
  'packages.close': true,
  'packages.plan': true,
  'packages.change': true,
  'packages.list': true,
  'packages.check': true,
  'plugins.list': true,
  'plugins.others': true,
  'plugins.setEnabled': true,
  'plugins.document': true,
  'plugins.retry': true,
  'plugins.saveSettings': true,
  'plugins.chooseFolder': true,
}

export function buildApi(
  invoke: (channel: string, ...args: unknown[]) => Promise<unknown>,
  subscribe: OperatorApi['on'],
): OperatorApi {
  const api: Record<string, Record<string, unknown>> = {}
  for (const channel of Object.keys(CHANNELS)) {
    const [namespace, method] = channel.split('.')
    api[namespace] ??= {}
    api[namespace][method] = (...args: unknown[]) => invoke(channel, ...args)
  }
  return {
    ...api as unknown as Calls,
    on(event, listener) {
      if (!EVENTS.includes(event)) throw new Error(`There is no event ${event}`)
      return subscribe(event, listener)
    },
  }
}
