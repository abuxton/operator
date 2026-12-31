# 08: Organise and tidy sessions

**Needs:** 04, 06. **Spec:** sections 4.5, 4.8, 5.3, 6.

## Outcome

Any session, from any agent, can be tagged, noted, pinned, renamed and shown in its folder, and archived or deleted safely where its plugin supports that.

## Approach

Tags, notes, pins and names belong to the core and work the same for every agent, with no plugin code. Archive and delete touch an agent's files, so each platform does its own and refuses when a session is running.

## Out of scope

Bulk actions. Restoring from the archive inside the app. Auto-tag rules. Importing from gridwatch.

## Job 8.1: Tags, notes, pin and rename

**Files:** `core/api.ts`, `electron/session-store.ts`, `electron/meta-store.ts` and tests, `src/screens/Sessions/`

**Build**
- `sessions.setMeta(key: string, patch: Partial<SessionMeta>): Promise<ActionResult>`. Writes for one session are queued.
- Limits: tag 50 characters and 30 tags, title 1,000 characters on one line, notes 100,000 characters. Tags are trimmed, and duplicates are removed ignoring case.
- Pinned sessions come first in the list. There is a tag filter: any of the chosen tags.
- An empty rename goes back to the original title.
- Notes save half a second after typing stops, and when leaving the session.

**Tests**
- Two quick patches, tags then notes, both survive.
- `[' a ', 'A', '']` is saved as `['a']`.
- An unknown key returns an error and creates no file.
- Typing a note and switching session at once saves it to the first session.
- A corrupt file isn't overwritten: the person sees "Couldn't save: this session's notes file is damaged" and its path.

**Done when:** all four work for a Claude, a Copilot and a demo session, and survive a restart.

## Job 8.2: Archive, delete and show in folder

**Needs:** 8.1. **Files:** `plugins/claude/cli.ts`, `plugins/copilot/cli.ts`, `electron/reveal.ts` and tests, `src/screens/Sessions/`

**Build**
- `sessions.archive(key)`, `sessions.remove(key)`, `sessions.reveal(key, fileIndex?: number)`.
- Claude: gridwatch's `archiveClaudeSession` and `deleteClaudeSession`, to and from `projects-archived/`. Copilot: move to `session-state-archived/`, or remove the folder. Both keep gridwatch's rule: refused when running or written to in the last 60 seconds.
- `status: 'unknown'` relies on the 60-second rule alone, and the confirmation says "Operator can't tell whether this session is running."
- Confirm with the confirmation dialog (03, redrawn in 21). For delete: "This deletes the transcript from disk. It can't be undone." CANCEL has the focus.
- Metadata is kept on archive and removed on delete.
- `reveal` uses gridwatch's `isRevealAllowed` with the plugin's `revealRoots`.

**Tests**
- Archive and delete are refused for a running session, and no file moves.
- An archive that would overwrite is refused. A failure half-way puts the transcript back.
- A `cwd` of the home folder or `/` allows nothing to be revealed.
- A symlink inside `cwd` that points outside is refused.
- `claude/desktop` alone never offers archive.

**Done when:** tests pass on temporary folders, and Playwright archives a demo session.

## Watch for

- A file that has been deleted since the session: "That file no longer exists."
- Two Operator windows or a second copy of the app: hold a single-instance lock.
