import { z } from 'zod'
import { skillFile } from './file'

/** `open` adds a source in the staging folder, and `stage` installs one of its packages there. The others change the real thing. */
export const PACKAGE_ACTIONS = ['open', 'stage', 'install', 'update', 'disable', 'remove'] as const
export type PackageAction = (typeof PACKAGE_ACTIONS)[number]

const text = (most: number) => z.string().trim().min(1).max(most)
const scope = z.enum(['user', 'project'])

export const packageRequest = z.object({
  source: z.string().max(2000).describe('Where it comes from: `owner/repo`, an https address or the full path of a folder, or else what `listPackages` said. Empty for `disable` and `remove`.'),
  name: z.string().max(200).describe('The name of an offer, or for `update`, `disable` and `remove` the `id` of an installed one. Empty for `open`.'),
  scope: scope.describe('For every project, or only for the one in `projectDir`.'),
  projectDir: z.string().optional().describe('The full path of the project\'s folder.'),
  stagingDir: z.string().optional().describe('A folder of Operator\'s own, where the agent mustn\'t look by itself. There for `open`, `stage` and `install`. The first two change nothing outside it.'),
  deleteData: z.boolean().optional().describe('For `remove`: the person also wants what the package saved to go. Without it, that stays.'),
}).meta({ id: 'PackageRequest' })

export const packageStep = z.object({
  program: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/).describe('The program\'s name, without a path. It has to be in `access.runs` of the manifest.'),
  args: z.array(z.string().max(4000)).max(50).describe('Its arguments, one by one. No shell reads them.'),
  env: z.record(z.string(), z.string()).optional().describe('Variables to set for it.'),
  cwd: z.string().optional().describe('The folder to run it in, as a full path. Without it, the staging folder, or the person\'s home folder.'),
}).meta({ id: 'PackageStep' })

export const packageOffer = z.object({
  name: text(200).describe('What `packageCommand` takes as its `name`.'),
  description: z.string().max(2000).describe('What it says it is for. Empty if it doesn\'t say.'),
  runsOnInstall: text(4000).optional().describe('The command that the agent would run to install it. Operator shows it, and never installs such a package.'),
}).meta({ id: 'PackageOffer' })

const packageRun = z.object({
  kind: z.enum(['hook', 'monitor', 'mod', 'mcp', 'lsp', 'program', 'workflow']).describe('What makes it run: an event, the start of a session, the agent\'s own process, a server for tools, a server for a programming language, the agent by its name, or a workflow.'),
  name: z.string().max(300).describe('When it runs or what it is called, such as `PostToolUse, Write`.'),
  command: z.string().max(8000).describe('What runs: the command with its arguments, the address that is called, or the file.'),
  file: z.string().max(1000).describe('The one of `files` that says so.'),
}).meta({ id: 'PackageRun' })

const packagePart = z.object({
  kind: z.enum(['skill', 'command', 'agent']).describe('What it is to the agent.'),
  name: text(300).describe('Its name.'),
  file: z.string().max(1000).describe('The one of `files` that holds it.'),
}).meta({ id: 'PackagePart' })

export const packageContents = z.object({
  name: text(200).describe('Its name, as in the offer.'),
  version: z.string().max(200).optional().describe('The version by which the agent notices an update.'),
  description: z.string().max(2000).describe('What it says it is for. Empty if it doesn\'t say.'),
  files: z.array(skillFile.extend({ text: z.string().nullable().describe('Its text. Null when `unread` says why not.') })).max(1500).describe('Everything in it. What its source adds to it counts as a file too.'),
  hash: z.string().max(100).describe('A hash of all of it, made in the same way as for an installed one. Empty for one that is too large to read whole, which Operator doesn\'t install.'),
  runs: z.array(packageRun).max(2000).describe('Everything in it that can run.'),
  parts: z.array(packagePart).max(2000).describe('Its skills, commands and agents.'),
  brings: z.array(text(300)).max(200).describe('Other packages that the agent installs with it. Operator doesn\'t install one that has any.'),
  downloads: text(500).optional().describe('What else the agent fetches for it, which isn\'t among the files, in one sentence.'),
  live: z.literal(true).optional().describe('Set it when the agent goes on reading it from the folder that it came from, so that a later change there counts at once.'),
  updatesItself: z.boolean().describe('Whether the agent updates it without asking.'),
}).meta({ id: 'PackageContents' })

export const installedPackage = z.object({
  id: text(300).describe('What `packageCommand` takes as its `name`.'),
  name: text(200).describe('Its name.'),
  version: z.string().max(200).optional().describe('Its version.'),
  scope: z.enum(['user', 'project', 'other']).describe('For every project, or for one. `other` is one that Operator only shows, such as an organisation\'s.'),
  projectDir: z.string().optional().describe('The full path of the project, if it only works in one.'),
  enabled: z.boolean().describe('Whether it is switched on.'),
  source: z.string().max(2000).optional().describe('What `packageCommand` takes as its `source` to get it again. Leave it out when that isn\'t known, and then Operator can\'t look for updates.'),
  hash: z.string().max(100).describe('The same hash as in PackageContents.'),
  live: z.literal(true).optional().describe('The same as in PackageContents.'),
  updatesItself: z.boolean().describe('The same as in PackageContents.'),
}).meta({ id: 'InstalledPackage' })

export type PackageRequest = z.infer<typeof packageRequest>
export type PackageStep = z.infer<typeof packageStep>
export type PackageOffer = z.infer<typeof packageOffer>
export type PackageRun = z.infer<typeof packageRun>
export type PackagePart = z.infer<typeof packagePart>
export type PackageContents = z.infer<typeof packageContents>
export type InstalledPackage = z.infer<typeof installedPackage>
