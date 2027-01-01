// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { log, projectList, table } from './leveldb-fixture'
import { projectSessionTitle, readProjects } from './projects'

const CHANNEL = `01${'A'.repeat(22)}`

describe('readProjects', () => {
  let dir: string
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-projects-')) })
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

  it('finds project names in both ways that text is stored, without replaced ones', async () => {
    fs.writeFileSync(path.join(dir, '1.ldb'), table([['recents', 1, projectList({ chan_1: 'Before', chan_2: 'Gone' })]]))
    fs.writeFileSync(path.join(dir, '2.log'), log(2, [
      ['recents', projectList({ chan_1: 'Kitchen' })],
      ['more', projectList({ chan_3: 'Café ☕' }, { wide: true })],
      ['bad', '\x01epitaxy-project {'],
    ]))
    expect(Object.fromEntries(await readProjects(dir))).toEqual({ chan_1: 'Kitchen', chan_3: 'Café ☕' })
  })

  it('finds none in a database cut short, or without one', async () => {
    fs.writeFileSync(path.join(dir, '1.ldb'), table([['recents', 1, projectList({ chan_1: 'Kitchen' })]]).subarray(0, 60))
    expect((await readProjects(dir)).size).toBe(0)
    expect((await readProjects(path.join(dir, 'nowhere'))).size).toBe(0)
  })
})

describe('projectSessionTitle', () => {
  const projects = new Map([[`chan_${CHANNEL}`, 'Kitchen']])
  const relay = (user: string) => `<relay from="coordinator" reason="spawn">
  <cited id="cmsg_${CHANNEL}abc" author="user" at="2026-01-01T00:00:00Z">
      ${user}
  </cited>
  <cited id="cmsg_${CHANNEL}def" author="coordinator">Both are done.</cited>`

  it('names the project and the first thing the person asked', () => {
    expect(projectSessionTitle(relay('can you look at   the tiles'), projects)).toBe('Kitchen: can you look at the tiles')
  })

  it('shortens long requests, and copes with an unknown project or no request', () => {
    expect(projectSessionTitle(relay('x'.repeat(200)), projects)).toBe(`Kitchen: ${'x'.repeat(79)}…`)
    expect(projectSessionTitle(relay('hello'), new Map())).toBe('hello')
    expect(projectSessionTitle(relay('it&#39;s &quot;done&quot; A &amp; B'), new Map())).toBe('it\'s "done" A & B')
    expect(projectSessionTitle(relay('odd &#99999999; code'), new Map())).toBe('odd &#99999999; code')
    expect(projectSessionTitle(`<relay><project id="chan_${CHANNEL}" type="project">`, projects)).toBe('Kitchen')
  })

  it('reads a mention in a project', () => {
    const wake = `<wake reason="mention">
  <project id="chan_${CHANNEL}" type="project">
    <message trigger="true" from="human" id="cmsg_${CHANNEL}abc">you can delete them</message>
  </project>
</wake>`
    expect(projectSessionTitle(wake, projects)).toBe('Kitchen: you can delete them')
  })

  it('leaves ordinary prompts alone', () => {
    expect(projectSessionTitle('fix the build', projects)).toBeUndefined()
  })
})
