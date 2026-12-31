import type { PluginStatus } from '../../core/plugins'

const WORDS: Partial<Record<NonNullable<PluginStatus['problem']>, string>> = {
  'not-installed': 'Not found on this computer',
  'no-data': 'Installed, but nothing recorded yet',
  unreadable: "This version stores its data in a way Operator can't read",
}

/** Why a platform doesn't work, in words. Undefined when nothing is wrong. The other problems bring words of their own. */
export function problemWords({ problem, reason }: Pick<PluginStatus, 'problem' | 'reason'>): string | undefined {
  const words = problem && WORDS[problem]
  return words && reason ? `${words}. ${reason}` : words ?? reason
}
