# 08: Organise and tidy sessions

**Needs:** 04, 06, 22. **Spec:** sections 4.5, 4.8, 5.3, 6.

## Outcome

Any session, from any agent, can be tagged, noted, pinned, renamed and shown in its folder, and archived or deleted safely where its plugin supports that.

## Approach

8.1 and 8.2 were built on 2027-01-01, in PR 52. What is left was reviewed the same day:

- **8.3 and 8.4** are still wanted: adam chose both. They change Settings, as 9.4 and 9.5 do, so they come after 09. The warning that stays beside a broken config file (issue #49) is fixed with them.
- **8.5, archive and delete,** is proposed for after the first release. It is the only thing planned for the first version that can lose someone's work, nobody has seen how the Claude desktop app takes it, and nobody has asked for it. Without it, the first version never changes an agent's files, which is easy to promise and to check.

Tags, notes, pins and names belong to the core and work the same for every agent, with no plugin code. Archive and delete touch an agent's files, so each platform does its own and refuses when a session is running.

## Out of scope

Bulk actions. Restoring from the archive inside the app. Importing from gridwatch.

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

## Job 8.2: Show in folder

**Files:** `core/api.ts`, `electron/reveal.ts` and test, `src/screens/Sessions/`

**Build**
- `sessions.reveal(key, fileIndex?: number)` uses gridwatch's `isRevealAllowed` with the plugin's `revealRoots`.
- A session whose folder is gone says so, and offers no continue command. This is half of issue #49.

**Tests**
- A `cwd` of the home folder or `/` allows nothing to be revealed.
- A symlink inside `cwd` that points outside is refused.
- A file deleted since the session gives "That file no longer exists."

**Done when:** tests pass.

## Job 8.3: Tags by folder

**Needs:** 8.1. **Files:** `core/{auto-tags,config,session-filter}.ts` and tests, `src/screens/Settings/AutoTags.tsx`, `src/screens/Sessions/`

adam chose this from gridwatch's settings (2026-12-31).

**Build**
- A setting, `autoTags: { folder: string; tags: string[] }[]`, empty by default. `~` works in `folder`. Teach `allowedBy` to say this kind in words.
- `autoTagsFor(cwd: string | undefined, rules, system: { platform; home }): string[]`. A rule applies to its folder and everything under it. When several apply, their tags add up. Upper and lower case count as the same on macOS and Windows.
- They are worked out as sessions are shown, never saved in `meta/`. Changing a rule changes every session at once.
- They look different from the person's own tags, in words for screen readers too, and can't be removed from a session. Search and the tag filter find both. A tag that is both shows once, as the person's own.
- Settings lists the rules, adds one with the system's folder window, and removes one. A folder that isn't there is kept and marked NOT FOUND.
- 8.1's limits for tags apply.

**Tests**
- `/work/app` matches `/work/app` and `/work/app/src`, but not `/work/apple`. A trailing slash changes nothing.
- Windows paths match with either slash.
- A session with no folder gets none.
- A rule for `/` or the home folder is allowed, and tags everything under it.
- Removing a rule leaves the person's own tag of the same name.
- One wrong rule in `config.json` is named in Settings, and none of the rules apply until it is fixed.

**Done when:** a rule added in Settings, and one typed into `config.json`, both tag their sessions without a restart.

## Job 8.4: Where your notes and tags are, and clearing them

**Needs:** 8.1. **Files:** `electron/meta-store.ts` and test, `core/api.ts`, `src/screens/Settings/`

adam chose this from gridwatch's settings (2026-12-31).

**Build**
- Settings gets YOUR NOTES AND TAGS: the folder, how many sessions have any, SHOW FOLDER and CLEAR. The window never sends a path.
- CLEAR is for one agent or all of them. It confirms with the number: "This deletes your tags, notes, pins and names for 12 sessions. It can't be undone. The sessions themselves aren't touched." CANCEL has the focus.
- It waits its turn behind saves that are under way. Damaged files are deleted too, and counted.
- RESET EVERYTHING, for the config file, doesn't touch these, and says so.

**Tests**
- Clearing one agent leaves the others' files.
- Nothing outside `meta/` is deleted, including through a symlink inside it.
- A note being saved as CLEAR runs doesn't come back.
- If one file can't be deleted, the rest are, and the message gives the number left.

**Done when:** tests pass, and the agents' own folders are byte-for-byte unchanged.

## Job 8.5: Archive and delete (proposed for after the first release)

**Needs:** 8.1. **Files:** `plugins/claude/cli.ts`, `plugins/copilot/cli.ts`, `core/api.ts` and tests, `src/screens/Sessions/`

**First:** on a Mac, with a throwaway session, see what the Claude desktop app and VS Code show once a session of theirs has lost its transcript. Nobody has looked. If it breaks their list, don't offer either action for those sessions, and say why.

**Build**
- `sessions.archive(key)`, `sessions.remove(key)`.
- Claude: gridwatch's `archiveClaudeSession` and `deleteClaudeSession`, to and from `projects-archived/`. Copilot: move to `session-state-archived/`, or remove the folder. Both keep gridwatch's rule: refused when running or written to in the last 60 seconds.
- `status: 'unknown'` relies on the 60-second rule alone, and the confirmation says "Operator can't tell whether this session is running."
- Confirm with the confirmation dialog (03, redrawn in 21). For delete: "This deletes the transcript from disk. It can't be undone." CANCEL has the focus.
- Metadata is kept on archive and removed on delete. Token and activity numbers are kept (9.5).

**Tests**
- Archive and delete are refused for a running session, and no file moves.
- An archive that would overwrite is refused. A failure half-way puts the transcript back.
- `claude/desktop` alone never offers archive.

**Done when:** tests pass on temporary folders, and Playwright archives a demo session.

## Watch for

- Two Operator windows or a second copy of the app: hold a single-instance lock.
