interface Options { id: string; cwd: string; configDir?: string; system?: NodeJS.Platform }

const quote = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`

/** What carries a session on in a terminal. Claude Code only finds one from the folder it was started in. */
export function resumeCommand({ id, cwd, configDir, system = process.platform }: Options): string | undefined {
  const resume = `claude --resume ${id}`
  // No quoting works in both of its shells, and the folder is shown beside the command.
  if (system === 'win32') return resume
  // A line break or a terminal code in a folder's name could run something as it is pasted.
  if (/\p{Cc}/u.test(cwd + (configDir ?? ''))) return undefined
  return `${cwd && `cd ${quote(cwd)} && `}${configDir ? `CLAUDE_CONFIG_DIR=${quote(configDir)} ` : ''}${resume}`
}

/** A tag for the app that Claude Code says a session was used from. Undefined for one we don't know. */
export function startedFrom(entrypoint: string): string | undefined {
  if (entrypoint === 'cli') return 'CLI'
  if (entrypoint === 'claude-desktop') return 'DESKTOP'
  if (entrypoint === 'claude-vscode') return 'VS CODE'
  if (entrypoint.startsWith('sdk-')) return 'SDK'
  if (entrypoint.startsWith('remote')) return 'CLOUD'
}
