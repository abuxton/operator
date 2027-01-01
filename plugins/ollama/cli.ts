import fs from 'node:fs'
import type { PlatformRuntime, PluginContext } from '../../core/contract'
import type { Place, Process } from '../../core/process-watch'
import { createTerminalChats } from '../../core/terminal-chats'

/** Options of `ollama run` whose value can be the next word. `--think` takes one only after `=`. */
const TAKES_VALUE = new Set(['--keepalive', '--format', '--runner', '--dimensions', '--voice', '--review-model', '--permission-mode'])
/** These ask one question and stop, or only print something. */
const NOT_A_CHAT = new Set(['--ask', '--choice', '--level', '--help', '-h', '--version', '-v'])
/** The experimental chat, which lets the person pick a model. */
const PICKS = new Set(['-x', '--experimental-chat'])
const MODEL = /^[A-Za-z0-9][\w.:/-]{0,199}$/

/** Ollama's menu opens chats in the same process, so nothing tells which of them this is, or with which model. */
const MENU = { title: 'Ollama menu or chat' }

/**
 * The chat that a command line such as `ollama run llama3.2` opens. Undefined for any other command, and for one with a
 * prompt: that answers and stops. Only the model's name may leave here, because the rest can be a prompt.
 */
export function chatOf(command: string): { title: string; model?: string } | undefined {
  // The folder can have spaces in its name. A space before a slash starts another argument.
  const found = /^(?:\/(?:[^ ]| (?!\/))*\/)?ollama(?: (.+))?$/.exec(command)
  if (!found) return undefined
  const args = found[1]?.split(/\s+/) ?? []
  const run = args[0] === 'run'
  if (run) args.shift()
  const words: string[] = []
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--') {
      words.push(...args.slice(i + 1))
      break
    }
    if (!args[i].startsWith('-')) words.push(args[i])
    else if (NOT_A_CHAT.has(args[i].split('=')[0])) return undefined
    else if (TAKES_VALUE.has(args[i])) i++
  }
  if (!words.length) return !run || args.some((arg) => PICKS.has(arg)) ? MENU : undefined
  return run && words.length === 1 && MODEL.test(words[0]) ? { title: words[0], model: words[0] } : undefined
}

interface Options {
  /** Ollama's own folder. Only whether it is there matters. */
  dir: string
  /** Operator's own folder for this plugin. */
  dataDir: string
  log: PluginContext['log']
  system: { processes(): Promise<Process[]>; placeOf(pid: number): Promise<Place> }
  now?(): number
}

/** Ollama's chats and its menu, while they are open in a terminal. */
export const createCli = ({ dir, ...rest }: Options) => ({
  async detect() {
    return fs.existsSync(dir) ? { available: true } : { available: false, problem: 'not-installed' as const, reason: `It looked in ${dir}` }
  },
  ...createTerminalChats({
    ...rest,
    match: chatOf,
  }),
}) satisfies PlatformRuntime
