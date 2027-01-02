import { mkdir } from 'node:fs/promises'
import { z } from 'zod'
import { NODE_LEAST, lastWords, readResult, skillsCommand, SKILLS_VERSION, type SkillsAction, type SkillsResult } from '../../core/skills-cli'
import type { FoundProgram } from '../../core/tools'
import { findProgram } from '../tools/find'
import { runTool } from '../tools/run'

type ResultOf<A extends SkillsAction> = SkillsResult<A['do'] extends 'stage' | 'add' ? 'add' : Extract<A['do'], 'check' | 'update' | 'remove'>>

/** An agent as the tool knows it, and the folders it puts skills in for it. */
export interface ToolAgent { id: string; projectSkillsDir: string; globalSkillsDir?: string; universal: boolean }
const toolAgents = z.array(z.object({ id: z.string(), projectSkillsDir: z.string(), globalSkillsDir: z.string().nullish().transform((dir) => dir ?? undefined), universal: z.boolean() }))

const AGENTS_LIMIT_MS = 60_000

/** Asks the tool's own library. npx puts the package's folder in the PATH. */
const LIST_AGENTS = `
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const bin = process.env.PATH.split(path.delimiter).find((each) => /[\\\\/]_npx[\\\\/]/.test(each))
const { getSupportedAgents } = await import(pathToFileURL(path.join(bin, '../skills/dist/index.mjs')))
console.log(JSON.stringify(getSupportedAgents()))`

export interface SkillsCli {
  find(): Promise<FoundProgram>
  agents(): Promise<ToolAgent[]>
  /** Runs the tool in a folder. `said` is what it wrote beside its answer. */
  run<A extends SkillsAction>(action: A, options: { cwd: string; signal?: AbortSignal; timeoutMs?: number }): Promise<{ results: ResultOf<A>[]; said: string }>
}

/** Runs the `skills` tool. `folder` is an empty one of Operator's own. */
export function createSkillsCli({ npxPath, folder }: { npxPath(): string; folder: string }): SkillsCli {
  const find = () => findProgram('npx', { set: npxPath() || undefined, asks: 'node', least: NODE_LEAST })
  let agents: Promise<ToolAgent[]> | undefined

  async function npx(args: string[], cwd: string, limits: { signal?: AbortSignal; timeoutMs?: number } = {}) {
    const found = await find()
    if ('problem' in found) throw new Error(`Operator needs Node.js ${NODE_LEAST} or later to install skills`)
    await mkdir(folder, { recursive: true })
    return runTool({
      program: found.path,
      // npx looks in the folder of the project it is started in, and would run a program called `skills` from there,
      // or ask a registry that the project names. A project must not decide that, so npx gets a folder of ours instead.
      args: ['--prefix', folder, ...args],
      cwd, ...limits,
      // Git itself waits for ever for a download that has stalled. This ends one after 30 seconds of next to nothing.
      // The tool's version is fixed, so npm needs nothing newer than what it has, and gives up on a registry that says nothing.
      env: { npm_config_update_notifier: 'false', npm_config_ignore_scripts: 'true', npm_config_prefer_offline: 'true', npm_config_fetch_timeout: '30000', GIT_HTTP_LOW_SPEED_LIMIT: '1000', GIT_HTTP_LOW_SPEED_TIME: '30' },
    })
  }

  async function askAgents(): Promise<ToolAgent[]> {
    const { stdout, stderr } = await npx(['-y', '-p', `skills@${SKILLS_VERSION}`, 'node', '--input-type=module', '-e', LIST_AGENTS], folder, { timeoutMs: AGENTS_LIMIT_MS })
    try { return toolAgents.parse(JSON.parse(stdout)) } catch { throw new Error(lastWords(stderr) || "The skills tool didn't say where its agents keep skills") }
  }

  return {
    find,
    async agents() {
      await mkdir(folder, { recursive: true })
      agents ??= askAgents()
      try { return await agents } catch (error) {
        agents = undefined
        throw error
      }
    },
    async run(action, { cwd, ...limits }) {
      const said = await npx(skillsCommand(action).args, cwd, limits)
      const what = action.do === 'stage' ? 'add' : action.do
      return { results: readResult(what, said) as never, said: said.stderr }
    },
  }
}
