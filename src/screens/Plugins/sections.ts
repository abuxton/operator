import type { PluginStatus } from '../../../core/plugins'
import { sectionTargets } from '../../rain/targets'

/** The parts of an agent's page, in order, by element id. */
export const SECTIONS = {
  'plugin-requirements': 'Requirements',
  'plugin-changes': 'Changes to your computer',
  'plugin-settings': 'Settings',
  'plugin-limits': 'Limits',
  'plugin-access': 'Access',
  'plugin-about': 'About',
  'plugin-log': 'Log',
} as const
export type SectionId = keyof typeof SECTIONS

export const PAGE_TARGETS = sectionTargets(SECTIONS)

type Needs = Pick<PluginStatus, 'requires'>

export const needsInstall = ({ requires = [] }: Needs) => requires.filter(({ kind }) => kind === 'install')
export const needsChange = ({ requires = [] }: Needs) => requires.filter(({ kind }) => kind !== 'install')

/** One that runs, but has nothing new to show, such as a server that is off. */
export const isOffline = ({ state, reason }: Pick<PluginStatus, 'state' | 'reason'>) => state === 'ready' && Boolean(reason)

/** The part of the page that helps with a platform's problem, if one does. */
export function helpFor(agent: Needs, platform: Needs & Pick<PluginStatus, 'state' | 'reason' | 'problem' | 'settings'>): SectionId | undefined {
  if (platform.problem === 'not-installed') return 'plugin-requirements'
  if (platform.problem === 'needs-setup' && platform.settings.length) return 'plugin-settings'
  if (isOffline(platform) && [agent, platform].some((each) => needsChange(each).length)) return 'plugin-changes'
}
