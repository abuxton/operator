import { z } from 'zod'
import { skillFile } from './file'
import { firstProblem } from './manifest'
import { installedPackage, packageContents, packageOffer, packageStep, type InstalledPackage, type PackageAction, type PackageContents, type PackageOffer, type PackageRequest, type PackageStep } from './package'

export const skillDef = z.object({
  refId: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/).describe('What Operator calls it when it asks for a file. It stays the same while the skill stays where it is, and is never a path.'),
  folderId: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/).describe('Stands for the real folder, with links followed. Two agents that use one folder give the same, so the skill shows once.'),
  name: z.string().min(1).max(200).describe('The skill\'s name: from its `SKILL.md`, or else its folder\'s.'),
  description: z.string().max(2000).describe('What it says it is for. Empty if it doesn\'t say.'),
  scope: z.enum(['user', 'synced', 'project', 'plugin', 'managed']).describe('Where it comes from: the person\'s own, their account with the agent, a project, a plugin of the agent, or their organisation.'),
  projectDir: z.string().optional().describe('The full path of the project, if it only works in one.'),
  pluginName: z.string().max(200).optional().describe('The agent\'s plugin that brought it, for the scope `plugin`.'),
  folder: z.string().describe('The full path of its folder, as the agent finds it. Only shown to the person.'),
  files: z.array(skillFile).max(200).describe('Its files, at most 200.'),
  estimatedTokens: z.number().int().nonnegative().describe('About how many tokens its `SKILL.md` takes.'),
  modifiedAt: z.iso.datetime({ offset: true }).describe('When the newest of its files last changed.'),
  hash: z.string().max(100).describe('A hash of every file\'s name and contents, which changes when any of them does. Empty for a skill that is too large to read whole.'),
  removable: z.boolean().describe('Whether it is the person\'s to remove. True only for the scopes `user` and `project`.'),
  notLoaded: z.string().trim().min(1).max(300).optional().describe('Why the agent passes over this skill although it is there, in one sentence. Leave it out when you aren\'t sure.'),
}).meta({ id: 'Skill' })

export type { SkillFile } from './file'
export type SkillDef = z.infer<typeof skillDef>

/** The methods of an agent. All are optional: an agent without skills has none. */
export interface AgentRuntime {
  /** Every skill it would load: those for all projects, and those in these folders. */
  listSkills?(projectDirs: string[]): Promise<SkillDef[]>
  /** The text of one of a skill's `files`. Null for anything else, and for one that is `unread`. */
  readSkillFile?(refId: string, name: string): Promise<string | null>
  /** What to run for this. Nothing of it runs here: Operator shows it, runs it, and looks at what it did. */
  packageCommand?(action: PackageAction, request: PackageRequest): Promise<PackageStep[]>
  /** What the source that was opened in this folder has. */
  listOffers?(stagingDir: string): Promise<PackageOffer[]>
  /** One that was staged in this folder. Null when it isn't there. */
  readPackage?(stagingDir: string, name: string): Promise<PackageContents | null>
  /** Those that are installed: for everything, and in these folders. */
  listPackages?(projectDirs: string[]): Promise<InstalledPackage[]>
}
export type SkillMethods = Required<Pick<AgentRuntime, 'listSkills' | 'readSkillFile'>>
export type PackageMethods = Required<Pick<AgentRuntime, 'packageCommand' | 'listOffers' | 'readPackage' | 'listPackages'>>

/** What each agent method must answer with. Skills are checked one by one, by `parseSkills`. */
export const AGENT_RESULTS = {
  listSkills: z.array(z.unknown()),
  readSkillFile: z.string().nullable(),
  packageCommand: z.array(packageStep).min(1).max(5),
  listOffers: z.array(packageOffer).max(5000),
  readPackage: packageContents.nullable(),
  listPackages: z.array(installedPackage).max(5000),
} satisfies Record<keyof AgentRuntime, z.ZodType>

export type AgentMethod = keyof AgentRuntime
export type AgentArgs<M extends AgentMethod> = Parameters<NonNullable<AgentRuntime[M]>>
export type AgentResult<M extends AgentMethod> = z.infer<(typeof AGENT_RESULTS)[M]>

/** Keeps the valid skills. Of two with one id, the first is kept. `problems` says what was wrong with the others. */
export function parseSkills(raw: unknown): { skills: SkillDef[]; problems: string[] } {
  const skills = new Map<string, SkillDef>()
  const problems: string[] = []
  for (const item of Array.isArray(raw) ? raw : [raw]) {
    const result = skillDef.safeParse(item)
    const id: unknown = item?.refId
    const called = typeof id === 'string' ? id.slice(0, 100) : 'a skill'
    if (!result.success) problems.push(`${called}: ${firstProblem(result.error)}`)
    else if (skills.has(result.data.refId)) problems.push(`${called}: reported twice`)
    else skills.set(result.data.refId, result.data)
  }
  return { skills: [...skills.values()], problems }
}
