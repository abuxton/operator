import { access, readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { parseManifest, type PluginManifest } from '../../core/contract'
import type { RefusedPackage } from '../../core/plugins'

export interface PluginPackage { manifest: PluginManifest; dir: string }

const MANIFEST = 'operator.plugin.json'

async function candidates(root: string): Promise<string[]> {
  const names = await readdir(root).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') console.error('Could not look for plugins:', error)
    return []
  })
  return names.sort().map((name) => path.join(root, name))
}

/** Null when the folder isn't a package. Throws, with a reason for the person, when it is a broken one. */
async function read(dir: string): Promise<PluginPackage | null> {
  let text: string
  try {
    text = await readFile(path.join(dir, MANIFEST), 'utf8')
  } catch (error) {
    if (['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) return null
    throw new Error(`${MANIFEST} can't be read`, { cause: error })
  }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch (error) {
    throw new Error(`${MANIFEST} is not valid JSON`, { cause: error })
  }
  const result = parseManifest(raw)
  if (!result.ok) throw new Error(result.error)
  const { main } = result.manifest
  if (main) {
    await access(path.join(dir, main)).catch((error) => {
      throw new Error(`its entry file, ${main}, is missing`, { cause: error })
    })
  }
  return { manifest: result.manifest, dir }
}

/** Finds packages in path order. A package that clashes with an earlier one is refused, whole. */
export async function discover(
  roots: string[],
  skip: string[] = [],
): Promise<{ packages: PluginPackage[]; refused: RefusedPackage[] }> {
  const refused: RefusedPackage[] = []
  const refuse = (dir: string, reason: string) => refused.push({ folder: path.basename(dir), reason })
  let packages: PluginPackage[] = []
  const owners = new Map<string, string>()

  for (const dir of (await Promise.all(roots.map(candidates))).flat()) {
    try {
      const found = await read(dir)
      if (!found || skip.includes(found.manifest.id)) continue
      const { id, contributes } = found.manifest
      const claims = [
        `package id "${id}"`,
        ...contributes.map((item) => `${item.kind} id "${item.id}"`),
        ...contributes.flatMap((item) => (item.kind === 'agent' ? [`sigil "${item.sigil}"`] : [])),
      ]
      const clash = claims.find((claim) => owners.has(claim)) ?? claims.find((claim, at) => claims.indexOf(claim) !== at)
      if (clash) throw new Error(`the ${clash} of ${id} is already used by ${owners.get(clash) ?? id}`)
      claims.forEach((claim) => owners.set(claim, id))
      packages.push(found)
    } catch (error) {
      refuse(dir, (error as Error).message)
    }
  }

  // Refusing a package can leave another's platform without its agent, so repeat until nothing changes.
  for (;;) {
    const agents = new Set(packages.flatMap(({ manifest }) =>
      manifest.contributes.flatMap((item) => (item.kind === 'agent' ? [item.id] : []))))
    const orphan = (found: PluginPackage) =>
      found.manifest.contributes.find((item) => item.kind === 'platform' && !agents.has(item.agent))
    const orphans = packages.filter(orphan)
    if (!orphans.length) return { packages, refused }
    for (const found of orphans) refuse(found.dir, `${orphan(found)!.id} needs the agent "${orphan(found)!.id.split('/')[0]}", which isn't installed`)
    packages = packages.filter((found) => !orphans.includes(found))
  }
}
