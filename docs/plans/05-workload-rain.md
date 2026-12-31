# 05: Live workload rain

**Needs:** 04. **Spec:** section 5.2 (the RAIN screen), 5.5.

## Outcome

The home screen is a full window of falling code in which each agent session is a group of streams: the conversation, its tools, its files, its subagents and its skills. At a glance the person sees who is busy and with what.

## Approach

The rain engine from 03 already has a `live` mode. This ticket adds two pure functions in front of it: one turns sessions into groups of streams, and one fits those groups into the columns there are. Both are tested without a browser. Over the canvas goes a layer of real buttons for pointer, keyboard and screen reader.

## Out of scope

Shorthand in the characters (13). Notifications. A menu-bar or screensaver version. The SKILLS screen: until 14, a skill stream opens its session.

## Job 5.1: Sessions to groups of streams

**Files:** `core/workload.ts` and test

**Build**
- `toGroups(sessions: Session[], now: number, opts: { windowHours: number }): StreamGroup[]`
- `interface StreamGroup { key: string; agent: string; stale: boolean; streams: WorkloadStream[] }`
- `interface WorkloadStream { id: string; kind: 'main' | ThreadRecord['kind']; label: string; speed: number; length: number; brightness: number; link: { to: 'session'; key: string; anchor?: string } | { to: 'skill'; name: string; agent: string } }`
- Included: running at any age, or active in the last `windowHours` (default 24, a setting).
- Which streams a group has, their order, and the limit of 8: spec section 5.2.
- Main `speed`: running 1, idle 0.25, unknown 0.1, ended 0. Other streams: 1 when they fall by the rules in the spec, else 0.1, or 0 when the session has ended. All are 0 when stale.
- Main `length`: context use from 0.15 to 1; with no figure, 0.3. Others: `min(1, 0.15 + log10(count + 1) / 3)`.
- `brightness`: 1 when active in the last minute, falling evenly to 0.25 at the edge of the window. Main is never dimmer than its group's other streams.
- `workloadSummary(sessions, now): { running: number; tokensToday: number | null; covers: string[] }`. `tokensToday` is `null` if no session has `daily`. `covers` lists the agents that do.

**Tests**
- A running session with tools, files, 2 subagents and 1 skill gives 6 streams in the spec's order. Once ended, it gives 1.
- 9 subagents and 3 skills give 8 streams, with the most recent 5 of the 12.
- A subagent that finished 9 minutes ago is there. At 11 minutes it isn't.
- No `threads`: one main stream.
- A session exactly 24 hours old is included. An `updatedAt` in the future gives brightness 1.
- "Today" is the local day.

**Done when:** tests pass.

## Job 5.2: Fit groups into columns

**Needs:** 5.1. **Files:** `core/rain-layout.ts` and test

**Build**
- `layoutGroups(groups: StreamGroup[], columns: number, previous?: Layout): Layout`, where `interface Layout { placed: { streamId: string; key: string; column: number }[]; hiddenSessions: number }`.
- One empty column between groups. When space is short, streams go in the order the spec gives, across all groups, before any session is left out. Then the least recent sessions go.
- Groups keep their place while they are on screen. A group that grows pushes its neighbours by as little as possible. Gaps left by departed groups are reused.

**Tests**
- Groups of 6 and 1 in 20 columns: all placed, and the groups never touch.
- 10 groups of 4 in 24 columns: every session has its main stream, and `hiddenSessions` is 0.
- 30 sessions in 20 columns: 10 main streams, and `hiddenSessions` is 20.
- A new group doesn't move existing ones when there is room.
- 0 columns, and 0 groups, give an empty layout.

**Done when:** tests pass.

## Job 5.3: RAIN screen

**Needs:** 5.2. **Files:** `src/screens/Rain/*.tsx`, `src/rain/engine.ts`, `e2e/workload.spec.ts`

**Build**
- Full content area. Header: `4 RUNNING · 1.2M TOKENS TODAY`, naming the agents covered when not every agent on screen reports tokens. Agent names come from manifests.
- The engine's `live` mode takes its columns from `layoutGroups` instead of repeating targets.
- The head of a main stream is the agent's sigil. Other heads are the kind marks in the spec's sketch, added to the bundled font or drawn by us if it lacks them.
- Hover or focus freezes the group, brightens it, dims the rest and decodes it, as the spec says. Click or Enter follows the stream's link.
- Keyboard: one Tab stop. Left and right move between sessions, up and down between a session's streams.
- A stream that starts, stops or appears does so smoothly over about a second.
- When sessions are left out, the header says `+12 MORE`, linking to SESSIONS.
- RAIN is the screen the app opens on.
- No sessions: the empty art and the plugins' reasons.

**Tests**
- Playwright with `demo`: the busiest demo session shows as many stream buttons as `toGroups` gives it. Its files stream opens its detail at the files section.
- The keyboard alone can reach a subagent stream and open it.
- With reduced motion, nothing moves and every stream can still be opened.
- Hiding the window stops the frame loop.

**Done when:** it stays under the frame budget with 20 sessions of 6 streams for 10 minutes, and memory doesn't keep growing.

## Task 5.4: Leave it running (person)

Put it on a second monitor for a working day. Is it clear at a glance who is busy? Do the streams of one session read as one thing? Say what to tune.
