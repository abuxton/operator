# 06: Copilot CLI plugin

**Needs:** 04. **Spec:** sections 1 (the test of success), 4.4, 4.5.

## Outcome

GitHub Copilot CLI sessions appear alongside Claude's, and nothing outside `plugins/copilot/` changed to make that happen.

## Approach

This is the proof of the architecture. gridwatch's Copilot logic is spread through `main.ts` and has no tests, so it is first pulled out with fixtures written for it, and then adapted. If the core has to change, the contract is wrong. Fix the contract in its own pull request, with the reason, and don't add a special case.

## Out of scope

Copilot skills (14). MCP, LSP, trusted folders and custom agents. Research reports and rewind snapshots.

## Job 6.1: Extract the Copilot parser

**Files:** `plugins/copilot/lib/{events,logs,workspace,tokens}.ts` and tests, `plugins/copilot/__fixtures__/`

**Build**
- From gridwatch `electron/main.ts`: `parseEventsFile`, `buildTokenIndex`, `parseTokenLine`, `contextWindowForModel`, `snapContextWindow`, `extractOverview`, the files list from `parseRewindIndex`, and the token rules inside `scanAllSessions`.
- `resolveTokens(input: { log?; events; stored? }): TokenStats`, with gridwatch's order: process log history, then `events.jsonl` snapshots, then a saved snapshot, then none.
- Process logs are read line by line, not whole.
- `workspace.yaml` is parsed with js-yaml.
- Hand-written fixtures: a session with compactions, one that only shut down, one with old-style logs, one whose logs were pruned, a research session, a review session, and a malformed one.

**Tests**
- One per fixture. The compaction fixture has a peak of 162,697 on a Claude 4 model, giving a window of 200,000.
- An unknown model with a compaction peak of 102,400 gives 128,000, marked estimated. The same figure from a shutdown gives no window.
- `<skill-context` messages aren't used as the last prompt.
- A read that fails part-way returns `null` and isn't cached.

**Done when:** tests pass with no Electron imports.

## Job 6.2: The Copilot package

**Needs:** 6.1. **Files:** `plugins/copilot/{operator.plugin.json,index.ts,cli.ts}` and tests

**Build**
- Manifest: package and agent `copilot`, name `GitHub Copilot`, sigil `G`, platform `copilot/cli`.
- `kind`: `research` when the first prompt starts `Researching: `, `review` when the code-review agent ran, else `coding`.
- `status`: look for evidence that a session is running, such as a process log whose pid is alive and which has registered the session. With no reliable evidence, report `unknown`, and record what was tried in a comment.
- `threads` for tools and files, from the events and the rewind index. Add subagents and skills only if the events record them reliably.
- Token snapshots that must outlive Copilot's log pruning are saved in `ctx.dataDir`, not in Copilot's folder. An existing `gridwatch.json` snapshot is read as a fallback and never written.
- `badges` is `['CLI']`. `continueCommand` is `copilot --resume=<id>`, as gridwatch has it. Check it against the installed version, and whether it has to be run from the session's folder. If it does, quote the folder as the Claude plugin does.
- `contextMissing` is `pruned` or `not-recorded`, by gridwatch's rule.

**Tests**
- The contract test kit passes.
- After a scan, the fixture folder is byte-for-byte unchanged.
- A session in a folder with quotes, spaces and `$(…)` in its name gives a command that runs nothing else. A line break in the name gives no command.
- With the logs deleted after a first scan, a second scan by a new instance still has the peak.

**Done when:** `git diff --stat develop` lists only `plugins/copilot/`, and both agents' sessions appear together in RAIN and SESSIONS. State this in the pull request.

## Task 6.3: Check against real Copilot data (person)

Compare a few sessions with gridwatch, as in 4.5.
