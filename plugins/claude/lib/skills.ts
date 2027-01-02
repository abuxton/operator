// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import fs from 'node:fs/promises'
import path from 'node:path'
import { pluginSkills, projectFolders, skillsFrom, type SkillSource } from '../../../core/skill-folders'

type Json = Record<string, unknown>
const asObject = (value: unknown): Json => (value && typeof value === 'object' && !Array.isArray(value) ? value as Json : {})
const readJson = async (file: string): Promise<Json> => {
  try { return asObject(JSON.parse(await fs.readFile(file, 'utf8'))) } catch { return {} }
}
/** The folders in a folder, without hidden ones. */
const foldersIn = async (dir: string): Promise<string[]> => {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => [])
  return entries.filter((entry) => !entry.name.startsWith('.') && !entry.isFile()).map(({ name }) => path.join(dir, name)).sort()
}

/** Where an organisation puts skills for everyone on a computer. */
export const managedSkillsDir = (platform: NodeJS.Platform): string => path.join({
  darwin: '/Library/Application Support/ClaudeCode',
  win32: 'C:\\Program Files\\ClaudeCode',
}[platform as string] ?? '/etc/claude-code', '.claude', 'skills')

interface PluginRoot { root: string; pluginName: string; projectDir?: string }

/**
 * The plugins that Claude Code would load: those installed, and the newest copy of each from the person's account,
 * unless they are switched off. What is in plugins/cache and plugins/marketplaces is only on offer.
 */
async function pluginRoots(dir: string, projects: string[]): Promise<PluginRoot[]> {
  const found: PluginRoot[] = []
  const switches = async (...files: string[]) =>
    Object.assign({}, ...(await Promise.all(files.map(readJson))).map(({ enabledPlugins }) => asObject(enabledPlugins))) as Json
  const own = path.join(dir, 'settings.json')
  const { plugins } = await readJson(path.join(dir, 'plugins', 'installed_plugins.json'))
  for (const [key, installs] of Object.entries(asObject(plugins))) {
    for (const install of Array.isArray(installs) ? installs.map(asObject) : []) {
      const { installPath: root, projectPath } = install
      if (typeof root !== 'string') continue
      const projectDir = typeof projectPath === 'string' ? path.resolve(projectPath) : undefined
      if (projectDir && !projects.includes(projectDir)) continue
      // The later file has the last word.
      const on = await switches(own, ...(projectDir ? ['settings.json', 'settings.local.json'].map((name) => path.join(projectDir, '.claude', name)) : []))
      if (on[key] !== false) found.push({ root, pluginName: key.split('@')[0], projectDir })
    }
  }

  const newest = new Map<string, { root: string; at: number }>()
  for (const org of await foldersIn(path.join(dir, 'plugins', 'synced'))) {
    for (const root of await foldersIn(org)) {
      const { name } = await readManifest(root)
      const at = (await fs.stat(root).catch(() => undefined))?.mtimeMs ?? 0
      const called = typeof name === 'string' && name ? name : path.basename(root)
      if (at > (newest.get(called)?.at ?? -1)) newest.set(called, { root, at })
    }
  }
  const on = await switches(own)
  for (const [pluginName, { root }] of newest) if (on[`${pluginName}@synced`] !== false) found.push({ root, pluginName })
  return found.sort((a, b) => a.pluginName.localeCompare(b.pluginName) || a.root.localeCompare(b.root))
}

const readManifest = (root: string) => readJson(path.join(root, '.claude-plugin', 'plugin.json'))

/** The skills that Claude Code finds by itself. Those built into it aren't files, so they aren't here. */
export const claudeSkills = ({ dir, managedDir }: { dir: string; managedDir: string }) => skillsFrom(async (projectDirs) => {
  const own = path.join(dir, 'skills')
  const projects = [...new Set((await Promise.all(projectDirs.map(projectFolders))).flat())]
  const roots = await pluginRoots(dir, projects)
  return [
    { dir: own, scope: 'user', skip: ['synced'] },
    ...(await foldersIn(path.join(own, 'synced'))).map((org): SkillSource => ({ dir: org, scope: 'synced' })),
    { dir: managedDir, scope: 'managed' },
    ...projects.map((projectDir): SkillSource => ({ dir: path.join(projectDir, '.claude', 'skills'), scope: 'project', projectDir })),
    ...(await Promise.all(roots.map(async (plugin) => pluginSkills({ ...plugin, skills: (await readManifest(plugin.root)).skills })))).flat(),
  ]
})
