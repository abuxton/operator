import type { SessionRecord } from './contract'
import { contextShare } from './format'

// The five marks at the top of a session's streams: its agent, where it runs, its state, what it's doing now and how full its context is.

/** What each mark means, in the order the key shows them. `src/rain/icons.ts` draws them. */
export const PLACES = { terminal: 'Terminal', desktop: 'Desktop app', editor: 'Editor', cloud: 'Cloud', server: 'In the background' } as const
export const STATES = { waiting: 'Waiting for you', working: 'Working', idle: 'Idle', ended: 'Ended' } as const
export const DOINGS = {
  reading: 'Reading', editing: 'Editing', running: 'Running a command', thinking: 'Thinking', helpers: 'Subagents at work', tool: 'Using another tool',
} as const
export const FULLNESS = { roomy: 'Plenty of room', half: 'Over half full', full: 'Nearly full' } as const
/** Nothing is guessed: what an agent doesn't say shows as this. */
export const NOT_KNOWN = 'Not known'
export const NOTHING = 'Nothing now'

export type State = keyof typeof STATES
export type Mark = keyof typeof PLACES | State | keyof typeof DOINGS | keyof typeof FULLNESS | 'nothing' | 'unknown'

type Facts = Pick<SessionRecord, 'status' | 'turn' | 'doing' | 'threads'>

/** `undefined` when the agent doesn't say. */
export function stateOf({ status, turn, threads = [] }: Facts): State | undefined {
  if (status === 'ended' || status === 'idle') return status
  if (status === 'unknown') return undefined
  // An agent that doesn't say whose turn it is is at work if something in the session moved just now.
  return turn === 'ready' ? 'idle' : turn ?? (threads.some(({ running }) => running) ? 'working' : undefined)
}

export function doingOf(session: Facts): keyof typeof DOINGS | 'nothing' | undefined {
  const state = stateOf(session)
  if (state === 'waiting' || state === 'idle' || state === 'ended') return 'nothing'
  return session.doing
}

export function fullnessOf(context: SessionRecord['context']): keyof typeof FULLNESS | undefined {
  const used = contextShare(context)
  return used ? (used.share < 0.5 ? 'roomy' : used.share < 0.8 ? 'half' : 'full') : undefined
}
