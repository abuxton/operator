# 04: Claude CLI plugin and Sessions screen

**Needs:** 02, 03. **Spec:** sections 4.4, 4.5, 5.1, 6.

## Outcome

Operator shows the person's real Claude Code sessions, live, in a searchable list with a detail panel. This is the first version worth using.

## Approach

gridwatch's transcript parser is well tested and has no Electron imports, so it moves across nearly unchanged and a thin adapter turns its output into `SessionRecord`. The Sessions screen is written fresh: gridwatch's is 1,135 lines with branches for each source. The new one reads capabilities and never asks which agent it is showing.

## Out of scope

Claude desktop (07). Tags, notes, rename, archive and delete (08). Charts beyond one context history in the detail panel (09). Estimates of what `CLAUDE.md` files cost in context.

## Job 4.1: Port the transcript parser

**Files:** `plugins/claude/lib/{transcripts,files,config-dir}.ts` and tests, `plugins/claude/__fixtures__/`

**Build**
- Port from gridwatch: `electron/claude-sessions.ts`, `electron/claude-session-files.ts`, and `forEachLine`, `fileFingerprint` and `mapWithConcurrency` from `electron/main.ts`. Bring their tests and fixtures. `validateClaudeDir` isn't needed: `detect()` reports a wrong folder.
- Replace the module-level folder override with a parameter: `claudeDir({ setting?: string; env?: string; home: string }): string`, in the order setting, `CLAUDE_CONFIG_DIR`, `~/.claude`.
- Add `daily: { date; inputTokens; outputTokens }[]` to the parse result. Each API request counts on its local calendar day. Input includes cache reads and writes. A request whose lines share a message id counts once.
- Add `threads` (spec section 4.5). Tools: the number of calls and the time of the last. Files: the number changed and the time of the last edit. Skill: one per skill used, with its count and last use; first confirm in a transcript of your own how Claude Code records a skill being used, then write an invented fixture in that shape.
- Check the model-to-window table against Anthropic's current models page, and note the date in a comment.

**Tests**
- All ported tests pass.
- Requests at 23:59 and 00:01 local time land on two days. Set `TZ` in the test, and cover a daylight-saving change.
- A message split over three lines counts once in `daily`.
- A half-written last line is skipped and everything before it is kept.

**Done when:** tests pass and nothing in `plugins/claude/lib` imports Electron.

## Job 4.2: The Claude package

**Needs:** 4.1. **Files:** `plugins/claude/{operator.plugin.json,index.ts,cli.ts}` and tests

**Build**
- Manifest: package and agent `claude`, name `Claude`, sigil `C`, platform `claude/cli` with surface `cli` and one `folder` setting, `dataDir`, labelled "Claude data folder".
- `scan` lists transcripts, parses changed files with at most 8 at once, and maps to `SessionRecord`. `status` is `running` when `liveClaudeSessionIds` has the id, `idle` when it isn't running but changed in the last 10 minutes, and otherwise `ended`. If the live-sessions folder doesn't exist, `status` is `unknown`.
- `kind` is `review` if any subagent type contains "review", else `coding`.
- Subagent threads come from file names and modified times in `<session>/subagents/`, without parsing them in `scan`. One is running when its session is and its file changed in the last 60 seconds. The label is `agentType` from its `.meta.json`.
- Skip transcripts with no prompts and no tokens, as gridwatch does.
- `detail` gives prompts, context history, compactions, files changed and subagents. `revealRoots` gives the session's `cwd` and its transcript folder.

**Tests**
- The contract test kit passes against the fixtures.
- A session with the test's own process id as its pid is `running`. With a dead pid it isn't.
- A second scan with no changes parses no files (count the reads).
- A session with 7 tool calls, 2 files and one skill used twice has three threads with counts 7, 2 and 2.
- A subagent file changed 10 seconds ago in a running session is running. In an ended session it isn't.
- A missing `~/.claude` gives `available: false` with the reason "No Claude Code data at <path>".
- One unreadable transcript among three leaves two sessions.

**Done when:** with the plugin on, real sessions appear in `sessions.list()`.

## Job 4.3: Sessions list

**Needs:** 4.2. **Files:** `src/screens/Sessions/{SessionsScreen,SessionRow,Filters}.tsx`, `core/session-filter.ts` and test, `src/shell/useSessions.ts`

**Build**
- Row: status mark and word, sigil, title, repository, or the folder when the agent records no repository (Claude Code doesn't), branch, badges, context bar with a percentage (`~` when estimated), time since last activity, STALE when it is.
- Newest activity first, with running sessions above the rest. 20 per page.
- Filters: text, agent, platform, status, kind. Agent and platform choices come from the loaded plugins and appear only when there are two or more.
- `filterSessions(sessions: Session[], f: SessionFilter): Session[]`. Text matches title, last prompt, repository, folder, branch and tags. Every word must match, ignoring case.
- Each visible row is a rain target: weight from how recent it is, speed from status, accent and glyphs from its agent. Activating one opens it.
- The screen passes `{ ready: false }` to `useStreamTargets` until the first snapshot arrives, or a plugin says why there is none.
- Empty states: no data anywhere (from each plugin's reason), and no match for the filters, with a CLEAR FILTERS button.

**Tests**
- `filterSessions` for each filter alone and two together. The text `login FIX` finds "Fix login redirect".
- Text containing `(` or `*` is matched literally.
- Playwright with `demo`: filtering to running shows only running rows. Selecting a row and then refreshing keeps it selected. A stopped plugin's rows show STALE.

**Done when:** a list of 1,000 generated sessions scrolls and filters with no visible lag.

## Job 4.4: Session detail

**Needs:** 4.3. **Files:** `src/screens/Sessions/detail/*.tsx`, `core/format.ts` and test

**Build**
- Panel beside the list, loaded on demand: title, full path, models, version, prompts (newest first, long ones folded), context history as a spark line with compactions marked, usage and cost by model, subagents, files changed.
- Tools and skills used, with counts. Each section and each subagent has an anchor, so a stream can link to it.
- Sections with no data are left out. `contextMissing` is explained in words.
- Prompts are shown as plain text, never as HTML.
- `formatTokens`, `formatUSD`, `formatAgo`, and a setting to hide cost.

**Tests**
- `formatTokens(1234)` is `1.2K`. `formatUSD(0.004)` is `<$0.01`. `formatAgo` for a future time is `now`.
- A prompt containing `<img src=x onerror=…>` appears as text.
- Opening B while A's detail is still loading never shows A's data under B's title.
- `detail` returning `null` shows "This session is no longer on disk."

**Done when:** a real session's figures match what gridwatch shows for the same session, except output tokens. Those can be higher here: gridwatch counts only the first line of each message, and this takes the largest figure.

## Task 4.5: Check it against real data (person)

Run it next to gridwatch for a day. Compare the session count, titles, context percentage and cost of a few sessions, and report differences. Higher output tokens, and so cost, are expected (4.4).

## Watch for

- Transcript formats change between Claude Code releases. Unknown lines are ignored, never fatal.
- Two sessions can have the same title. Rows are identified by key.
- A session with no `cwd`.
