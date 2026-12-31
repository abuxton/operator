# 09: Tokens and Activity screens

**Needs:** 04, 06. **Spec:** sections 5.2, 5.3.

## Outcome

The person can see where tokens and money go, and when their agents have been busy, by agent and platform.

## Approach

All the sums live in one tested module. The screens draw them with the ASCII kit, except the chart over time, which uses Recharts. Agents report different things, so every total says what it covers and never fills a gap with a guess.

## Out of scope

Skill usage totals (14). Budgets and alerts. Export. Converting tokens to money for agents that don't report cost.

## Job 9.1: Usage sums

**Files:** `core/stats.ts` and test

**Build**
- `usageTotals(sessions): { costUSD: number | null; withCost: number; withoutCost: number; outputTokens: number; cacheReadShare: number | null }`
- `byDay(sessions, from, to): { date: string; perAgent: Record<string, number> }[]` with empty days filled in.
- Some agents give only a rough daily total (20.1). `byDay` counts it, and marks that agent's days `estimated`.
- `byProject(sessions)` and `byModel(sessions)`, largest first.
- `activityGrid(sessions, weeks: 52, today): { date: string; count: number; level: 0 | 1 | 2 | 3 | 4 }[]`

**Tests**
- No session with cost gives `costUSD: null`, not 0.
- Days on both sides of a daylight-saving change each appear once.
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

**Done when:** totals for one real session match its detail panel.

## Job 9.3: ACTIVITY screen

**Needs:** 9.1. **Files:** `src/screens/Activity/*.tsx`, `e2e/activity.spec.ts`

**Build**
- A 52-week heatmap in block characters, with sessions by hour of day and by weekday.
- Choosing a day lists its sessions. Choosing a session opens it.
- Each cell's label reads like "Tuesday 8 December, 5 sessions". Arrow keys move by day and week.
- Rain targets: the days with activity in the last four weeks.

**Tests**
- Playwright: choosing a day lists as many sessions as its label says.
- The keyboard alone can reach any day and open a session.
- Levels can be told apart in the Bone preset by character, not only by colour.

**Done when:** both tests pass with reduced motion on and off.
