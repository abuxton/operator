# 09: Tokens and Activity screens

**Needs:** 04, 06, 22. **Spec:** sections 5.2, 5.3.

## Outcome

The person can see where tokens and money go, and when their agents have been busy, by agent and platform.

## Approach

Reviewed on 2027-01-01 against what is built. TOKENS and ACTIVITY are the two screens that still say "Not built yet". Three things changed since this was written:

- Claude Code deletes transcripts after 30 days by default (`cleanupPeriodDays`), so a year of activity can't come from the agents' files alone. Operator has to keep its own daily numbers, from as early as possible: 9.5.
- The Copilot plugin gives no `usage` or `daily` yet, though its events have them: 9.6.
- A session's cost and its split by model are totals for its whole life, while its tokens are known per day. Over a range, the two can't be added up the same way: 9.1.

Build in this order: 9.5, 9.1, 9.2, 9.3, 9.6, 9.4.

All the sums live in one tested module. The screens draw them with the ASCII kit, except the chart over time, which uses Recharts. Agents report different things, so every total says what it covers and never fills a gap with a guess.

## Out of scope

Skill usage totals (14). Budgets and alerts. Export. Converting tokens to money for agents that don't report cost. Getting back days that were deleted before Operator first ran.

## Job 9.1: Usage sums

**Needs:** 9.5. **Files:** `core/stats.ts` and test

**Build**
- Every function takes sessions and remembered ones (9.5) together, and counts one that is in both once.
- Tokens in a range come from `daily`. Input includes what was read from and written to the cache, so it is far larger than output: keep the two apart everywhere.
- Cost and models belong to whole sessions. For a range, they cover the sessions active in it, and the screen says so: "whole sessions active in this range".
- A session is active on each day in its `daily`. Without `daily`, on the days it was created and last updated.
- `usageTotals(sessions): { costUSD: number | null; withCost: number; withoutCost: number; withUsage: number; cacheReadShare: number | null }`
- `byDay(sessions, from, to): { date: string; perAgent: Record<string, number> }[]` with empty days filled in.
- Some agents give only a rough daily total (20.1). `byDay` counts it, and marks that agent's days `estimated`.
- `byProject(sessions)` and `byModel(sessions)`, largest first.
- `activityGrid(sessions, weeks: 52, today): { date: string; count: number; level: 0 | 1 | 2 | 3 | 4 }[]`

**Tests**
- No session with cost gives `costUSD: null`, not 0.
- Days on both sides of a daylight-saving change each appear once.
- A session that ran on three days counts on each, and its cost once.
- An empty list doesn't divide by zero.
- 29 February is in the grid in a leap year.

**Done when:** tests pass.

## Job 9.2: TOKENS screen

**Needs:** 9.1. **Files:** `src/screens/Tokens/*.tsx`, `e2e/tokens.spec.ts`

**Build**
- Range 1D, 1W, 1M, ALL, and agent and platform filters. Totals, tokens per day stacked by agent (Recharts), then bars by project and by model.
- Beside each total: "from 41 of 60 sessions", when some don't report it. Estimated days have `~` in front of the number.
- The cost setting hides every money figure.
- Rain targets: each project bar and each model bar.

**Tests**
- Playwright with `demo`: changing the range changes the total. With cost hidden, no `$` appears on the page.
- The chart colours follow a palette change without a reload.

Changed after a check with real sessions (2027-01-01): Claude Code's own totals are often more than its transcripts add up to. Subagents now count on their days, and the rest counts in a range that holds the whole session, with a note that it has no day.

**Done when:** the whole-life totals of one real session match its detail panel.

## Job 9.3: ACTIVITY screen

**Needs:** 9.1. **Files:** `src/screens/Activity/*.tsx`, `e2e/activity.spec.ts`

**Build**
- A 52-week heatmap in block characters, with sessions by hour of day and by weekday.
- Choosing a day lists its sessions. Choosing a session opens it. One that the agent has deleted since is listed as NO LONGER ON DISK and doesn't open.
- Above the heatmap: "Operator has kept count since <the day it began>." Days before that show what was still on disk.
- Each cell's label reads like "Tuesday 8 December, 5 sessions". Arrow keys move by day and week.
- Rain targets: the days with activity in the last four weeks.

**Tests**
- Playwright: choosing a day lists as many sessions as its label says.
- The keyboard alone can reach any day and open a session.
- Levels can be told apart in the Bone preset by character, not only by colour.

**Done when:** both tests pass with reduced motion on and off.

## Job 9.4: The agent each screen starts with

**Needs:** 9.2, 9.3. **Files:** `core/config.ts`, `src/screens/{Sessions,Tokens,Activity}/`, `src/screens/Settings/`, tests

adam chose this from gridwatch's settings (2026-12-31).

**Build**
- A setting, `startAgent`: an agent's id, or `all`, the default. SESSIONS, TOKENS and ACTIVITY start with their agent filter on it.
- The filters stay free to change. That lasts while the screen is open and doesn't change the setting.
- If that agent is off, missing or has no plugin here, screens start with all agents. The setting is kept, because the file may be shared with another computer.
- A link to a session, such as one from the rain, always shows it, whatever the setting.
- Settings offers it only when there are two or more agents. RAIN always shows every agent.

**Tests**
- With `startAgent` set to a demo agent, all three screens start on it. CLEAR FILTERS shows every agent.
- With an id nobody has, every screen shows all agents.
- A stream of another agent opens its session.

**Done when:** tests pass.

## Job 9.5: Remember days after an agent forgets them

**Files:** `electron/history-store.ts` and test, `core/history.ts` and test, `electron/session-store.ts`, `core/api.ts`, `src/screens/Settings/`

adam agreed to this on 2027-01-01: daily totals and project folders, never titles or prompts.

**Build**
- For each session, keep its key, platforms, project folder, created and updated times, `daily`, `usage` and last seen time. No title, prompt, note or file name.
- It is kept in the app's data folder, in one file per year of the session's start, written with `atomicWriteJson`, at most once a minute and on closing.
- A session that is still on disk always wins over what was remembered. A failed or empty scan never removes anything.
- A new call, `history.get()`, gives the remembered sessions that are no longer on disk.
- Settings says what is kept and where, with CLEAR. Deleting a session in Operator (8.5) keeps its numbers, and the confirmation says so.
- The demo's sessions are never kept.

**Tests**
- A session that disappears between two scans is still counted, with its last numbers.
- A session that comes back is counted once.
- A damaged file is kept under another name, and counting goes on in a new one.
- Nothing from a title or prompt is in the file.
- After CLEAR, a scan that was under way doesn't bring old sessions back.

**Done when:** tests pass, and it has run for a day on a real computer without noticeable disk use.

## Job 9.6: Copilot's tokens

**Files:** `plugins/copilot/` only

**Build**
- Fill `daily` and `usage` from `session.usage_record` events, by local day and by model. The event format is in the schema inside the `@github/copilot-linux-x64` package.
- Don't use the token figure in `session.shutdown`: on real data it was far too high.
- Leave cost out unless an event gives it in money.
- A session with no such events has neither field. It isn't zero.

**Tests**
- A session over midnight is split between two days.
- A subagent's tokens count towards the session.
- An old session without usage events has no `usage`.

**Done when:** tests pass, and the numbers are believable for one real session.
