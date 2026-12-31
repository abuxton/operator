# 05: Live workload rain

**Needs:** 04. **Spec:** section 5.2 (the RAIN screen), 5.5.

## Outcome

The home screen is a full window of falling code in which each stream is one agent session, and its speed, length, brightness and colour show what that session is doing.

## Approach

The rain engine from 03 already has a `live` mode. This ticket adds the mapping from sessions to streams as one pure function, so what the rain means can be tested, and a layer of real buttons over the canvas for pointer, keyboard and screen reader.

## Out of scope

Shorthand in the characters (13). Notifications. A menu-bar or screensaver version.

## Job 5.1: Sessions to streams

**Files:** `core/workload.ts` and test

**Build**
- `toStreams(sessions: Session[], now: number, opts: { windowHours: number }): WorkloadStream[]`, where `WorkloadStream` has `key`, `label`, `speed`, `length`, `brightness`, `agent` and `stale`.
- Included: running at any age, or active in the last `windowHours` (default 24, a setting).
- `speed`: running 1, idle 0.25, unknown 0.1, ended 0. Stale is 0.
- `length`: latest context use from 0.15 to 1. With no figure, 0.3.
- `brightness`: 1 when active in the last minute, falling evenly to 0.25 at the edge of the window.
- `workloadSummary(sessions, now): { running: number; tokensToday: number | null; covers: string[] }`. `tokensToday` is `null` if no session has `daily`. `covers` lists the agents that do.
- The order is stable: a session keeps its column while it is on screen.

**Tests**
- One case for each rule above, including a session exactly 24 hours old (included) and an `updatedAt` in the future (brightness 1).
- A new session doesn't move the others' columns.
- "Today" is the local day.

**Done when:** tests pass.

## Job 5.2: RAIN screen

**Needs:** 5.1. **Files:** `src/screens/Rain/*.tsx`, `src/rain/engine.ts`, `e2e/workload.spec.ts`

**Build**
- Full content area. Header: `4 RUNNING · 1.2M TOKENS TODAY`, with "(Claude only)" style wording when not every agent on screen reports tokens. Agent names come from manifests.
- Sigil at each stream's head. Hover or focus freezes the stream and decodes it into title, agent, platform, status and context use. Click or Enter opens the session in SESSIONS.
- A session that starts or stops changes speed smoothly over about a second.
- When there are more sessions than columns, the least recent are left out and the header says `+12 MORE`, linking to SESSIONS.
- RAIN is the screen the app opens on.
- No sessions: the empty art and the plugins' reasons.

**Tests**
- Playwright with `demo`: the number of stream buttons equals the number of recent demo sessions. Tab then arrow keys then Enter opens the right session.
- With reduced motion, nothing moves and every stream can still be opened.
- Hiding the window stops the frame loop.

**Done when:** it stays under the frame budget with 60 sessions for 10 minutes, and memory doesn't keep growing.

## Task 5.3: Leave it running (person)

Put it on a second monitor for a working day. Is it clear at a glance who is busy? Is it distracting? Say what to tune.
