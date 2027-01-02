import type { PackageContents } from './contract'
import type { PackageFact } from './packages'
import { FACT_KINDS, reviewSkill, type ReviewedFile, type SkillFact } from './skill-review'

const MAIN = 'SKILL.md'

/** The line that a command stands on, when its file is JSON or plain text. */
function lineOf(text: string | null | undefined, command: string): number | undefined {
  const at = [JSON.stringify(command).slice(1, -1), command].map((form) => text?.indexOf(form) ?? -1).find((each) => each >= 0)
  return at === undefined ? undefined : text!.slice(0, at).split('\n').length
}

/** What is worth reading in a package: everything that can run, and then what ticket 14 looks for in each skill. Commands and agents are instructions too, so they are read in the same way. */
export function reviewPackage({ files, runs, parts }: Pick<PackageContents, 'files' | 'runs' | 'parts'>): PackageFact[] {
  const texts = new Map(files.map(({ name, text }) => [name, text]))
  const running = runs.map(({ kind, name, command, file }): PackageFact => {
    const line = kind === 'program' || kind === 'workflow' ? undefined : lineOf(texts.get(file), command)
    return { kind: `package-${kind}`, file, ...(line && { line }), detail: name && command !== file ? `${name}: ${command}` : command }
  })

  const left = new Map(files.map((file) => [file.name, file as ReviewedFile]))
  const found: SkillFact[] = []
  /** Reviews some of the files as one skill, whose folder or file this is. */
  const look = (main: string, name: string, folder: string | undefined) => {
    const own = folder === undefined ? [main] : [...left.keys()].filter((each) => each.startsWith(folder))
    const short = (each: string) => (each === main ? MAIN : folder === undefined ? each : each.slice(folder.length))
    const back = new Map(own.map((each) => [short(each), each]))
    found.push(...reviewSkill(own.flatMap((each) => (left.has(each) ? [{ ...left.get(each)!, name: short(each) }] : [])), name, [])
      .map((fact) => ({ ...fact, file: back.get(fact.file) ?? fact.file })))
    for (const each of own) left.delete(each)
  }
  for (const { kind, name, file } of parts) {
    // One at the top of the package would take everything else for its own.
    const folder = file.slice(0, -MAIN.length)
    if (/\.md$/i.test(file)) look(file, name, kind === 'skill' && folder ? folder : undefined)
  }
  found.push(...reviewSkill([...left.values()], '', []))
  // Every one of these is listed already.
  const programs = new Set(runs.flatMap(({ kind, file }) => (kind === 'program' || kind === 'workflow' ? [file] : [])))
  return [...running, ...found.filter(({ kind, file }) => kind !== 'script' || !programs.has(file)).sort((a, b) => FACT_KINDS.indexOf(a.kind) - FACT_KINDS.indexOf(b.kind))]
}
