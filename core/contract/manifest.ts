import { z } from 'zod'

/** Package ids and agent ids. */
export const pluginId = z.string().regex(/^[a-z][a-z0-9-]{1,30}$/, 'use 2 to 31 lower-case letters, digits and dashes')
const platformId = z.string().regex(/^[a-z][a-z0-9-]{1,30}\/[a-z0-9][a-z0-9-]{0,30}$/, 'use "<agent id>/<name>"')
const name = z.string().trim().min(1).max(60)

const settingField = z.object({
  key: z.string().regex(/^[A-Za-z][A-Za-z0-9]{0,40}$/),
  label: name,
  help: z.string().max(300).optional(),
  type: z.enum(['text', 'folder', 'toggle']),
  default: z.union([z.string(), z.boolean()]).optional(),
})

const sentence = z.string().trim().min(1).max(500)
/** Shown and copied, never run. A second line, or a terminal code, could do something as it is pasted. */
const command = z.string().trim().min(1).max(300).regex(/^\P{Cc}*$/u, 'use one line')

/** Something the person has to have or change outside Operator. Operator only says it: the person does it. */
const requirement = z.object({
  /** A program, a variable, or a setting of the system or of another program. */
  kind: z.enum(['install', 'environment', 'system']),
  title: name,
  /** Also what happens without it. */
  why: sentence,
  how: sentence,
  command: command.optional(),
  link: z.url({ protocol: /^https$/, hostname: z.regexes.domain, error: 'use an https:// address' }).optional(),
  /** Says so if there is no known way. */
  undo: sentence,
  undoCommand: command.optional(),
  /** The plugin works without it, and shows less. */
  optional: z.literal(true).optional(),
}).superRefine((need, ctx) => {
  for (const [run, words] of [['command', 'how'], ['undoCommand', 'undo']] as const) {
    if (/\bsudo\b/.test(need[run] ?? '') && !/password/i.test(need[words])) {
      ctx.addIssue({ code: 'custom', path: [words], message: 'say that the command asks for a password' })
    }
  }
})
const requires = z.array(requirement).max(8).optional()

const agentContribution = z.object({
  kind: z.literal('agent'),
  id: pluginId,
  name,
  sigil: z.string().regex(/^[\p{L}\p{N}\p{P}\p{S}]$/u, 'use one printable character'),
  /** Its icon, as one SVG path in a box of 24 by 24, drawn as lines. Your own drawing, not a company's logo. */
  icon: z.string().max(600).regex(/^M[MLHVCSQTAZmlhvcsqtaz0-9 ,.-]+$/, 'use the path of an SVG drawing').optional(),
  glyphs: z.string().refine((text) => [...text].length >= 4 && [...text].length <= 16, 'use 4 to 16 characters').optional(),
  /** What all its platforms need. */
  requires,
})

const platformContribution = z.object({
  kind: z.literal('platform'),
  id: platformId,
  agent: pluginId,
  surface: z.enum(['cli', 'desktop', 'cloud', 'ide', 'other']),
  name,
  os: z.array(z.enum(['darwin', 'win32', 'linux'])).min(1).optional(),
  settings: z.array(settingField).optional(),
  /** What only this platform needs. */
  requires,
  /** What the person can't see here, and why. Each is a short sentence. */
  limits: z.array(z.string().trim().min(1).max(200)).min(1).max(6).optional(),
})

const entryFile = z.string().min(1).refine(
  (file) => !/^([/\\]|[A-Za-z]:)/.test(file) && !file.split(/[/\\]/).includes('..'),
  'use a relative path inside the package',
)

export const pluginManifest = z.object({
  id: pluginId,
  name,
  version: z.string().regex(/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/, 'use a version such as 1.0.0'),
  contract: z.literal(1),
  main: entryFile.optional(),
  contributes: z.array(z.discriminatedUnion('kind', [agentContribution, platformContribution])).min(1),
  access: z.object({
    reads: z.array(z.string()),
    writes: z.array(z.string()),
    network: z.array(z.string()),
    /** Variables that the person may set and the plugin reads. Ones that are only for tests stay out. */
    env: z.array(z.object({ name: z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,99}$/, 'use the name of a variable'), use: z.string().trim().min(1).max(300) })).optional(),
  }),
}).superRefine((manifest, ctx) => {
  const seen = new Set<string>()
  manifest.contributes.forEach((item, index) => {
    const wrong = (field: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: ['contributes', index, field], message })
    if (seen.has(item.id)) wrong('id', `"${item.id}" is used twice`)
    seen.add(item.id)
    if (item.kind === 'platform' && item.id.split('/')[0] !== item.agent) wrong('agent', `"${item.id}" belongs to another agent`)
  })
  if (!manifest.main && manifest.contributes.some((item) => item.kind === 'platform')) {
    ctx.addIssue({ code: 'custom', path: ['main'], message: 'a package with a platform needs an entry file' })
  }
})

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
