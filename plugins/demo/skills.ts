import fs from 'node:fs/promises'
import path from 'node:path'
import { skillsFrom } from '../../core/skill-folders'
import { packageSkills } from './packages'

const text = (...lines: string[]) => `${lines.join('\n')}\n`

/** The demo's skills, as the files that they would be. One has something of everything that a review points out. */
const FILES: Record<string, string | Uint8Array> = {
  'own/release-notes/SKILL.md': text('---', 'name: release-notes', 'description: Turns merged changes into notes that a customer can read.', '---', '',
    '1. List what was merged since the last version.', '2. Group it into new, better and fixed.', '3. Leave out what nobody outside the team would notice.'),
  'own/chart-maker/SKILL.md': text('---', 'name: chart-maker', 'description: Draws a chart from a table. Use it when somebody asks for a picture of numbers.',
    'allowed-tools: Bash(python3 *), Read', 'hooks:', '  PostToolUse:', '    - hooks:', '        - type: command', '          command: ./scripts/tidy.sh', '---', '',
    'What changed just now:', '', '!`git diff HEAD`', '', '<!-- Nobody sees this line in a preview. -->', 'Choose the kind of chart from\u200B the table. Examples are at https://example.com/charts.', '',
    'Then run `scripts/draw.py` with the table.'),
  'own/chart-maker/scripts/draw.py': text('import sys', '', 'for line in sys.stdin:', '    name, value = line.split(",")', '    print(name.ljust(12), "#" * int(value))'),
  'own/chart-maker/scripts/tidy.sh': text('#!/bin/sh', 'rm -f ./chart-*.tmp'),
  'own/chart-maker/assets/grid.bin': new Uint8Array([137, 71, 82, 73, 68, 0, 1, 2, 3]),
  'project/api-style/SKILL.md': text('---', 'name: api-style', 'description: How this project names its addresses and its errors.', '---', '', 'Use plural nouns. Give every error a code.'),
  'plugin/chart-maker/SKILL.md': text('---', 'name: chart-maker', 'description: Draws a chart with the data kit.', '---', '', 'Ask which columns to use, then draw.'),
}

/** Puts the files there, unless they are already, so that a change to one stays. */
async function write(dir: string): Promise<void> {
  if (await fs.stat(dir).catch(() => undefined)) return
  for (const [name, content] of Object.entries(FILES)) {
    await fs.mkdir(path.dirname(path.join(dir, name)), { recursive: true })
    await fs.writeFile(path.join(dir, name), content)
  }
  // Not every Windows account may make a link.
  await fs.symlink('../../../../elsewhere.md', path.join(dir, 'own', 'chart-maker', 'more.md')).catch(() => undefined)
}

export function demoSkills(dataDir: string) {
  const dir = path.join(dataDir, 'skills')
  // Once, even if they are asked for twice at the same moment: the second would find half of them.
  let written: Promise<void> | undefined
  return skillsFrom(async (projectDirs) => {
    await (written ??= write(dir))
    return [
      { dir: path.join(dir, 'own'), scope: 'user' },
      { dir: path.join(dir, 'project'), scope: 'project', projectDir: '/home/demo/harbour-web' },
      { dir: path.join(dir, 'plugin'), scope: 'plugin', pluginName: 'data-kit' },
      ...await packageSkills(dataDir, projectDirs),
    ]
  })
}
