# 27: Codex CLI plugin

**Needs:** 04, 14, 20, 23. **Spec:** sections 4.4, 4.5, 4.10. **Issue:** #129.

## Outcome

Sessions of OpenAI's Codex show in the rain, under SESSIONS, TOKENS and ACTIVITY, and its skills under SKILLS. Each has its name, folder, branch, models, prompts, tools, files, subagents, tokens by day, context and a command to carry it on.

## Approach

adam asked for it on 2027-01-02, before Grok, "at least the local command line agent version" **[adam]**. It comes after 0.1.2. The rest is **[call]**.

What Codex leaves behind, from its source (read on 2026-12-28) and from running 0.180.0 on Linux against a pretend model (2027-01-02):

| Where, in `~/.codex` | What is there | What isn't |
|---|---|---|
| `sessions/<year>/<month>/<day>/rollout-<time>-<id>.jsonl`, and `archived_sessions` | Folder, git branch, models, prompts, tools, changed files, each turn's start and end, the tokens of each request, how full the context is, compactions | Requests for permission. Cost |
| `session_index.jsonl` | Names of sessions. The last one of an id counts | |
| `thread-writer-locks/` | A lock for each session | Whether it is open: a background program keeps the lock after the terminal is closed |
| The running programs | Each open `codex`, since when, and its folder | Which session it has open, unless it was started with `codex resume <id>` |

- **Two forms.** Older files have an event for each thing. Newer ones, `paginated`, have `item_completed`. Both are read.
- **Permission.** An approved command that takes long and one that waits for a yes look the same. So such a session shows as working, `limits` says why, and the rabbit stays away. A question that Codex asks with `request_user_input` is written down, so that one brings the rabbit. A hook in the person's Codex settings could tell about permissions. That would change their settings, so it isn't part of this.
- **Running.** An open `codex` has the session in its folder that was used last since it started, or the one it was told to resume. A turn that is still open in the background program counts too, for an hour after the last sign of life.
- **Where it ran** comes from `originator`. `source` said `vscode` for a session in a terminal.
- **Tokens.** Newer versions write a record for each request. For older ones, the rise of the running total counts. A fork's file can begin with a copy of the other session, which isn't counted again.
- **Subagents** have files of their own. They show inside the session that started them, and their tokens count there.

## Out of scope

Codex in the cloud. Skills that Codex's plugins bring, and which skills are switched off: both need its `config.toml`, and Operator has no reader for that form. Installing Codex's plugins.

## Job 27.1: The plugin

**Files:** `plugins/codex/`, `plugins/support.json`, `e2e/app.ts`, and the pages that are written from manifests

**Tests**
- A session in the older form and one in the newer form each give their folder, models, prompts, tools and files.
- Totals that are repeated count once, and so does a request that has both a record and a total.
- A fork doesn't count what it copied. Subagents and theirs count for the session that started them.
- A session is running only with an open Codex in its folder, or a turn open in the background program that was there when the turn began.
- A command without an answer is work. A question without an answer waits for the person.
- A file in an unknown form is counted as unreadable, and the others still show.
- Nothing in Codex's folder changes.

**Done when:** tests pass, and a real Codex in a terminal shows as working, ready, and no longer running after it was closed. Done on Linux on 2027-01-02, with a turn stopped at a permission prompt, a resumed session and a fork.

## Task 27.2: Try it on a Mac (a person)

Ask Codex something in a terminal on a Mac with a real account. It should fall in the rain while it is open, with its tokens, and the command under CONTINUE should carry it on. adam's Mac has the `~/.codex` folder but no sessions yet.
