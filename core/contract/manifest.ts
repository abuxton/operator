import { z } from 'zod'

// The descriptions make docs/plugins/reference.md, for people who write a plugin. `lint` fails for a field without one.
// A schema with an `id` has its own table there. After a change, run `npm run docs:plugins`.

/** Package ids and agent ids. */
export const pluginId = z.string().regex(/^[a-z][a-z0-9-]{1,30}$/, 'use 2 to 31 lower-case letters, digits and dashes')
const platformId = z.string().regex(/^[a-z][a-z0-9-]{1,30}\/[a-z0-9][a-z0-9-]{0,30}$/, 'use "<agent id>/<name>"')
const name = z.string().trim().min(1).max(60)

const settingField = z.object({
  key: z.string().regex(/^[A-Za-z][A-Za-z0-9]{0,40}$/).describe('What the code and `config.json` call it. A letter, then up to 40 letters and digits. Changing it later loses what people had set.'),
  label: name.describe('Its name in PLUGINS.'),
  help: z.string().max(300).optional().describe('What it does, and what happens when it is empty.'),
  type: z.enum(['text', 'folder', 'toggle']).describe('The control for it. A `folder` is picked in the system\'s own window, and `~` at its start becomes the home folder.'),
  default: z.union([z.string(), z.boolean()]).optional().describe('Its value until the person sets one: true or false for a `toggle`, text for the others. Without one, the code gets nothing for this setting.'),
}).meta({ id: 'Setting' })

const sentence = z.string().trim().min(1).max(500)
/** Shown and copied, never run. A second line, or a terminal code, could do something as it is pasted. */
const command = z.string().trim().min(1).max(300).regex(/^\P{Cc}*$/u, 'use one line')

/** Something the person has to have or change outside Operator. Operator only says it: the person does it. */
const requirement = z.object({
  kind: z.enum(['install', 'environment', 'system']).describe('`install` is a program. `environment` is a variable. `system` is a setting of the computer or of another program.'),
  title: name.describe('What it is, such as `Acme 2.1 or later`.'),
  why: sentence.describe('What it is for, and what happens without it.'),
  how: sentence.describe('What the person does. It says so if the command asks for a password.'),
  command: command.optional().describe('One line that does it. Shown to copy, and never run by Operator.'),
  link: z.url({ protocol: /^https$/, hostname: z.regexes.domain, error: 'use an https:// address' }).optional().describe('The official page about it.'),
  undo: sentence.describe('How to go back, and what stays behind. It says so if there is no known way.'),
  undoCommand: command.optional().describe('One line that undoes it.'),
  optional: z.literal(true).optional().describe('Set it when the plugin works without this, and shows less. Otherwise leave it out.'),
}).superRefine((need, ctx) => {
  for (const [run, words] of [['command', 'how'], ['undoCommand', 'undo']] as const) {
    if (/\bsudo\b/.test(need[run] ?? '') && !/password/i.test(need[words])) {
      ctx.addIssue({ code: 'custom', path: [words], message: 'say that the command asks for a password' })
    }
  }
}).meta({ id: 'Requirement' })
const requires = z.array(requirement).max(8).optional()

const agentContribution = z.object({
  kind: z.literal('agent').describe('Says that this entry is an agent.'),
  id: pluginId.describe('The agent\'s id: 2 to 31 lower-case letters, digits and dashes, starting with a letter. No other plugin may have it.'),
  name: name.describe('The agent\'s name, as people know it.'),
  sigil: z.string().regex(/^[\p{L}\p{N}\p{P}\p{S}]$/u, 'use one printable character').describe('One printable character that stands for the agent in lists and leads its columns in the rain. No other plugin may have it.'),
  icon: z.string().max(600).regex(/^M[MLHVCSQTAZmlhvcsqtaz0-9 ,.-]+$/, 'use the path of an SVG drawing').optional().describe('Its icon, for people who chose icons instead of letters: one SVG path in a box of 24 by 24, drawn as lines. Your own drawing, not a company\'s logo.'),
  glyphs: z.string().refine((text) => [...text].length >= 4 && [...text].length <= 16, 'use 4 to 16 characters').optional().describe('4 to 16 characters that its rain favours.'),
  requires: requires.describe('What all its platforms need.'),
  noSkills: z.literal(true).optional().describe('Set it when the agent has no skills at all, and you have checked. Without this and without `listSkills`, Operator says that it doesn\'t know where they are.'),
  packages: z.string().regex(/^[a-z][a-z ]{1,29}$/, 'use one or two words in lower case').optional().describe('The agent\'s own word for the packages that people install for it, such as `plugin`. Set it when the agent has `packageCommand` and the methods beside it.'),
  skillsId: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/, 'use the name that npx skills has for it').optional().describe('The agent\'s name in `npx skills`, which installs skills for it: what `npx skills add --agent` takes. Use `universal` for an agent that reads `.agents/skills` and that the tool doesn\'t know. Without it, Operator can\'t install skills for the agent.'),
}).meta({ id: 'Agent' })

const platformContribution = z.object({
  kind: z.literal('platform').describe('Says that this entry is a platform: one place where the agent runs.'),
  id: platformId.describe('`<agent id>/<name>`, such as `acme/cli`.'),
  agent: pluginId.describe('The id of its agent, the same as in front of the `/`.'),
  surface: z.enum(['cli', 'desktop', 'cloud', 'ide', 'other']).describe('What kind of place it is.'),
  name: name.describe('Its name in PLUGINS.'),
  os: z.array(z.enum(['darwin', 'win32', 'linux'])).min(1).optional().describe('The systems it works on: macOS, Windows and Linux, in that order. Without this, all of them.'),
  settings: z.array(settingField).optional().describe('What the person can set. PLUGINS makes a control for each.'),
  requires: requires.describe('What only this platform needs. In this repository it is always there, and empty if there is nothing.'),
  limits: z.array(z.string().trim().min(1).max(200)).min(1).max(6).optional().describe('What the person can\'t see here, and why, each in a short sentence. It labels the platform LIMITED.'),
}).meta({ id: 'Platform' })

const entryFile = z.string().min(1).refine(
  (file) => !/^([/\\]|[A-Za-z]:)/.test(file) && !file.split(/[/\\]/).includes('..'),
  'use a relative path inside the package',
)

export const pluginManifest = z.object({
  id: pluginId.describe('The plugin\'s id: 2 to 31 lower-case letters, digits and dashes, starting with a letter. Its folder has the same name.'),
  name: name.describe('The plugin\'s name. Its `README.md` starts with `# ` and this.'),
  version: z.string().regex(/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/, 'use a version such as 1.0.0').describe('The plugin\'s own version, such as `1.0.0`.'),
  contract: z.literal(1).describe('The version of this contract.'),
  main: entryFile.optional().describe('The built entry file: `index.js`, which the build makes from `index.ts`. Needed when there is a platform.'),
  contributes: z.array(z.discriminatedUnion('kind', [agentContribution, platformContribution])).min(1).describe('The agent, and each place where it runs.'),
  access: z.object({
    reads: z.array(z.string()).describe('Each folder or file that it reads, such as `~/.acme/sessions`, or what it is in words.'),
    writes: z.array(z.string()).describe('The same for what it writes, apart from its own data folder. It is empty for every plugin so far.'),
    network: z.array(z.string()).describe('Each address that it talks to, and why.'),
    env: z.array(z.object({
      name: z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,99}$/, 'use the name of a variable').describe('The variable\'s name.'),
      use: z.string().trim().min(1).max(300).describe('What it is for.'),
    })).optional().describe('The variables that a person may set and the plugin reads. Ones that are only for tests stay out.'),
    runs: z.array(z.object({
      program: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/, 'use the name of a program').describe('The program\'s name, without a path.'),
      use: z.string().trim().min(1).max(300).describe('What Operator runs it for, and what it changes.'),
      least: z.string().regex(/^\d+\.\d+\.\d+$/, 'use a version such as 1.0.0').optional().describe('The oldest version that will do.'),
      setting: z.string().optional().describe('The `key` of the setting, of one of its platforms, where the person can say where the program is.'),
    })).optional().describe('The programs that `packageCommand` may name. The plugin never starts them: Operator does, after showing the command.'),
  }).describe('Everything it touches outside Operator. The person sees this list, so it has to be complete.'),
}).superRefine((manifest, ctx) => {
  const seen = new Set<string>()
  manifest.contributes.forEach((item, index) => {
    const wrong = (field: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: ['contributes', index, field], message })
    if (seen.has(item.id)) wrong('id', `"${item.id}" is used twice`)
    seen.add(item.id)
    if (item.kind === 'agent' && item.noSkills && item.skillsId) wrong('skillsId', 'an agent without skills can\'t have one')
    if (item.kind === 'platform' && item.id.split('/')[0] !== item.agent) wrong('agent', `"${item.id}" belongs to another agent`)
  })
  manifest.access.runs?.forEach(({ setting }, index) => {
    if (setting && !manifest.contributes.some((item) => item.kind === 'platform' && item.settings?.some(({ key }) => key === setting))) {
      ctx.addIssue({ code: 'custom', path: ['access', 'runs', index, 'setting'], message: `no platform has the setting "${setting}"` })
    }
  })
  if (!manifest.main && manifest.contributes.some((item) => item.kind === 'platform')) {
    ctx.addIssue({ code: 'custom', path: ['main'], message: 'a package with a platform needs an entry file' })
  }
}).meta({ id: 'Manifest' })

export type PluginManifest = z.infer<typeof pluginManifest>
export type AgentContribution = z.infer<typeof agentContribution>
export type PlatformContribution = z.infer<typeof platformContribution>
export type Requirement = z.infer<typeof requirement>
export type SettingField = z.infer<typeof settingField>

/** The first problem in words, e.g. `contributes.0.sigil: use one printable character`. */
export function firstProblem(error: z.ZodError): string {
  const { path, message } = error.issues[0]
  return path.length ? `${path.join('.')}: ${message}` : message
}

export function parseManifest(raw: unknown): { ok: true; manifest: PluginManifest } | { ok: false; error: string } {
  const result = pluginManifest.safeParse(raw)
  return result.success ? { ok: true, manifest: result.data } : { ok: false, error: firstProblem(result.error) }
}
