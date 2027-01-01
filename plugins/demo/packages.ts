import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import type { InstalledPackage, PackageContents, PackageMethods, PackageRequest, PackageStep } from '../../core/contract'
import { readFolder, type SkillSource } from '../../core/skill-folders'

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`
/** What is on offer, as the files that it would be. Changing one there makes an update. */
const SHOP: Record<string, string> = {
  'harbour-kit/plugin.json': json({ version: '1.0.0', description: 'Everything for a tidy harbour: knots, tides and a watch.' }),
  'harbour-kit/hooks.json': json({ PostToolUse: './scripts/tidy.sh' }),
  'harbour-kit/servers.json': json({ tides: 'node tides.js --port 0' }),
  'harbour-kit/scripts/tidy.sh': '#!/bin/sh\nrm -f ./knots-*.tmp\n',
  'harbour-kit/bin/knot': '#!/bin/sh\necho "over, under, through"\n',
  'harbour-kit/skills/anchor/SKILL.md': '---\nname: anchor\ndescription: Says when to drop anchor.\n---\n\n!`git status`\n\nWait for slack water.\n',
  'harbour-kit/commands/cast-off.md': 'Cast off, and say what is left on the quay.\n',
  'harbour-kit/agents/mate.md': 'You are the first mate. Check every knot twice.\n',
}
const OFFERS = [
  { name: 'harbour-kit', description: 'Everything for a tidy harbour: knots, tides and a watch.' },
  { name: 'made-here', description: 'Builds itself on your computer.', runsOnInstall: './build-it.sh --here' },
  { name: 'fleet', description: 'Brings a ship with it.' },
]
const SOURCE = 'demo/harbour'

/** Each step is one of these, run by Node.js, so that nothing that an agent uses is ever touched. */
const COPY = "const fs = require('fs'); const [from, to] = process.argv.slice(1); fs.rmSync(to, { recursive: true, force: true }); fs.cpSync(from, to, { recursive: true })"
const DELETE = "require('fs').rmSync(process.argv[1], { recursive: true })"
const WRITE = "require('fs').writeFileSync(process.argv[1], process.argv[2])"

async function contentsOf(dir: string, name: string): Promise<PackageContents> {
  const { files, hash } = await readFolder(dir, { most: 100, bytes: 1_000_000, skip: ['.off'] })
  const has = (file: string) => files.some((each) => each.name === file)
  const { version, description } = JSON.parse(files.find((file) => file.name === 'plugin.json')?.text ?? '{}')
  return {
    name, version: String(version ?? ''), description: String(description ?? ''), files, hash,
    runs: has('hooks.json') ? [
      { kind: 'hook', name: 'PostToolUse', command: './scripts/tidy.sh', file: 'hooks.json' },
      { kind: 'mcp', name: 'tides', command: 'node tides.js --port 0', file: 'servers.json' },
      { kind: 'program', name: 'knot', command: 'bin/knot', file: 'bin/knot' },
    ] : [],
    parts: has('hooks.json') ? [
      { kind: 'skill', name: 'anchor', file: 'skills/anchor/SKILL.md' }, { kind: 'command', name: 'cast-off', file: 'commands/cast-off.md' }, { kind: 'agent', name: 'mate', file: 'agents/mate.md' },
    ] : [],
    brings: name === 'fleet' ? ['ship@harbour'] : [], updatesItself: false,
  }
}

const placed = (dataDir: string, projectDir = '') => path.join(dataDir, 'packages', projectDir ? createHash('sha256').update(projectDir).digest('hex').slice(0, 16) : 'everywhere')

/** Where the skills of the installed ones are. */
export async function packageSkills(dataDir: string, projectDirs: string[]): Promise<SkillSource[]> {
  const found = await Promise.all([undefined, ...new Set(projectDirs)].map(async (projectDir) => {
    const names = await fs.readdir(placed(dataDir, projectDir)).catch(() => [])
    return names.sort().map((name): SkillSource => ({ dir: path.join(placed(dataDir, projectDir), name, 'skills'), scope: 'plugin', pluginName: name, ...(projectDir && { projectDir }) }))
  }))
  return found.flat()
}

/** Invented packages, in the demo's own folder. */
export function demoPackages(dataDir: string): PackageMethods {
  const shop = path.join(dataDir, 'shop')
  let written: Promise<void> | undefined
  async function write() {
    if (await fs.stat(shop).catch(() => undefined)) return
    for (const [name, content] of Object.entries({ ...SHOP, 'fleet/plugin.json': json({ version: '1.0.0' }) })) {
      await fs.mkdir(path.dirname(path.join(shop, name)), { recursive: true })
      await fs.writeFile(path.join(shop, name), content)
    }
  }
  const node = (code: string, ...args: string[]): PackageStep => ({ program: 'node', args: ['-e', code, ...args] })

  return {
    async packageCommand(action, { name, projectDir, stagingDir = '' }: PackageRequest) {
      await (written ??= write())
      const staged = path.join(stagingDir, 'staged')
      const here = path.join(placed(dataDir, projectDir), name)
      switch (action) {
        case 'open': return [node(WRITE, path.join(stagingDir, 'offers.json'), json(OFFERS))]
        case 'stage': return [node(COPY, path.join(shop, name), path.join(staged, name))]
        case 'install': case 'update': return [node(COPY, path.join(shop, name), here)]
        case 'disable': return [node(WRITE, path.join(here, '.off'), '')]
        case 'remove': return [node(DELETE, here)]
      }
    },
    listOffers: async (stagingDir) => JSON.parse(await fs.readFile(path.join(stagingDir, 'offers.json'), 'utf8')),
    readPackage: async (stagingDir, name) => {
      const dir = path.join(stagingDir, 'staged', name)
      return await fs.stat(dir).catch(() => undefined) ? contentsOf(dir, name) : null
    },
    async listPackages(projectDirs) {
      const found: InstalledPackage[] = []
      for (const projectDir of [undefined, ...new Set(projectDirs)]) {
        const dir = placed(dataDir, projectDir)
        for (const name of (await fs.readdir(dir).catch(() => [])).sort()) {
          const { version, hash } = await contentsOf(path.join(dir, name), name)
          const off = await fs.stat(path.join(dir, name, '.off')).then(() => true, () => false)
          found.push({ id: name, name, version, hash, scope: projectDir ? 'project' : 'user', ...(projectDir && { projectDir }), enabled: !off, source: SOURCE, updatesItself: false })
        }
      }
      return found
    },
  }
}
