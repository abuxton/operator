# 29: OpenCode plugin

**Needs:** 04, 14, 20, 23, 28. **Spec:** sections 4.4, 4.5, 4.10. **Issue:** #137.

## Outcome

Sessions of OpenCode in the terminal show in the rain, under SESSIONS, TOKENS and ACTIVITY, and its skills under SKILLS. Each has its name, folder, models, prompts, tools, files, subagents, tokens by day, cost and a command to carry it on.

## Approach

adam asked for it on 2027-01-02, after Codex and Grok **[adam]**. The rest is **[call]**.

OpenCode 2 is the current release. 1.19.6, of November 2026, was the last of the old package, `opencode-ai`. Both keep everything in one SQLite database, `opencode.db` in `~/.local/share/opencode`, in different tables. This is from the source (9c9c777e) and from running 1.19.6 and 2.7.0 on Linux against a pretend model, both on 2027-01-02:

| | OpenCode 2 | OpenCode 1 |
|---|---|---|
| Sessions | `session_v2` | `session` |
| Prompts and answers | `session_message` | `message`, with the words in `part` |
| Tools | `session_part`. In sessions that came from version 1, inside the message | `part` |
| At work | `time_busy` is later than `time_idle` | An answer that isn't complete |

If `session_v2` is there, only it counts, because version 2 takes the old sessions over and leaves the old tables behind. Both become one form in `lib/database.ts`, and the rest doesn't know which it was.

- **Reading without writing.** SQLite makes two files next to a database that nobody has open, even to read it, and leaves them there. So while there is no `-wal` file, the database is opened as one that can't change, which makes none. If OpenCode starts meanwhile, it is read again.
- **Only what changed is read.** A scan reads the list of sessions, and the messages only of those with a new time or still at work. What tools gave back stays in the database.
- **Output** is what OpenCode counts as output and as reasoning, together, because it keeps them apart and the other agents' output includes their reasoning.
- **Running.** OpenCode 2 has a server in the background that stays after the terminal is closed, so a server alone proves nothing. A session is running if its turn is open and an OpenCode was there before the turn began, or if an OpenCode in a terminal is matched to it, by the session it names or by its folder, as for Codex.
- **Waiting.** The `question` tool brings the rabbit. A request for permission is only in the server's memory: on disk the command looks as if it runs. The server would say so, but only for the password it keeps in a file, and Operator doesn't use passwords that weren't given to it. So it is a limit, and the page says so.
- **Forks** begin with a copy of the other session's messages, with their old times. What is older than the fork isn't counted.
- **Subagents** are sessions of their own. Their tokens aren't in the session that started them, so they are added.

## Out of scope

The desktop app and the website. How full the context is: the size of each model's window isn't with the sessions. Skills from addresses and folders in `opencode.json`, single `.md` files as skills, and a database that `OPENCODE_DB` puts elsewhere.

## Job 29.1: The plugin

**Files:** `plugins/opencode/`, `plugins/support.json`, `e2e/app.ts`, `e2e/fake-npx/npx.mjs`, and the pages that are written from manifests

**Tests**
- A session gives its folder, models, prompts, tools, files, tokens and cost, the same from both versions' tables.
- A session that version 2 took over shows once.
- A fork doesn't count what it copied. Subagents show in the session that started them, and their tokens count there.
- A session is running only with an OpenCode that was there before its turn, or one that is matched to it. A server alone isn't enough.
- A question waits for the person.
- A session that didn't change isn't read again.
- A database in an unknown form is said to be unreadable.
- Nothing in OpenCode's folder changes, not even a new file.

**Done when:** tests pass, and a real OpenCode 2 in a terminal shows as working, waiting, ready, and no longer running after it was closed. Done on Linux on 2027-01-02 with 2.7.0, with a permission prompt, a question, a subagent, a fork, a crash and a session resumed from another folder. 1.19.6 showed the same way, and was not disturbed by 182 scans while it worked.

## Task 29.2: Try it on a Mac (a person)

Done in part on 2027-01-02, on adam's Mac with OpenCode 1.19.6 and a local model, once with `run` and once on its screen:

- Folder, model, version, name and tokens match its database. The name comes after about 20 seconds, when OpenCode has made one, and the tokens once an answer is done.
- It is RUNNING and working while it answers, RUNNING and ready after that, and IDLE within 6 seconds of being closed.
- The command under CONTINUE, with `XDG_DATA_HOME` in front, carried it on from its own folder and from another one.

Still to try there: OpenCode 2, the command without `XDG_DATA_HOME`, a question, a request for permission, subagents, a fork and an account with a provider.
