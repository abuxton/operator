import { mkdir } from 'node:fs/promises'
import { NODE_LEAST, readResult, skillsCommand, type SkillsAction, type SkillsResult } from '../../core/skills-cli'
import type { FoundProgram } from '../../core/tools'
import { findProgram } from '../tools/find'
import { runTool } from '../tools/run'

type ResultOf<A extends SkillsAction> = SkillsResult<A['do'] extends 'stage' | 'add' ? 'add' : Extract<A['do'], 'check' | 'update' | 'remove'>>

export interface SkillsCli {
  find(): Promise<FoundProgram>
  /** Runs the tool in a folder. `said` is what it wrote beside its answer. */
  run<A extends SkillsAction>(action: A, options: { cwd: string; signal?: AbortSignal }): Promise<{ results: ResultOf<A>[]; said: string }>
}

/** Runs the `skills` tool. `folder` is an empty one of Operator's own. */
export function createSkillsCli({ npxPath, folder }: { npxPath(): string; folder: string }): SkillsCli {
  const find = () => findProgram('npx', { set: npxPath() || undefined, asks: 'node', least: NODE_LEAST })
  return {
    find,
    async run(action, { cwd, signal }) {
      const npx = await find()
      if ('problem' in npx) throw new Error(`Operator needs Node.js ${NODE_LEAST} or later to install skills`)
      await mkdir(folder, { recursive: true })
      const said = await runTool({
        program: npx.path,
        // npx looks in the folder of the project it is started in, and would run a program called `skills` from there,
        // or ask a registry that the project names. A project must not decide that, so npx gets a folder of ours instead.
        args: ['--prefix', folder, ...skillsCommand(action).args],
        cwd, signal,
        env: { npm_config_update_notifier: 'false', npm_config_ignore_scripts: 'true' },
      })
      const what = action.do === 'stage' ? 'add' : action.do
      return { results: readResult(what, said) as never, said: said.stderr }
    },
  }
}
