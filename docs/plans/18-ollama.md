# 18: Ollama in a terminal

**Needs:** 04, 20. **Spec:** sections 4.4, 4.5, 4.10.

## Outcome

While a chat with `ollama run` is open in a terminal, it falls in the rain and is listed under SESSIONS, with its model, its folder and how long it has been open. Once closed, it stays in the list as ended.

## Approach

Rewritten on 2027-01-01. adam runs agents in a terminal wherever possible, with VS Code and Claude desktop as the exceptions **[adam]**. The first plan was mostly about the Ollama app, which isn't on the Mac we test on. So the terminal comes first, and the app moves to after the first version.

What Ollama leaves behind, from its source and docs:

| Where | What is there | What isn't |
|---|---|---|
| The app's SQLite database, in `~/Library/Application Support/Ollama` on macOS and `%LOCALAPPDATA%\Ollama` on Windows | Chats with title, folder and times. Messages with model and times. Tool calls | Tokens, context use, cost |
| `~/.ollama/history` | The last prompts typed into `ollama run` | Times, models, replies, or which chat each belongs to. It keeps the last 100 |
| `GET /api/ps` on `127.0.0.1:11434` | Models loaded now, and when each unloads | Who is using them |
| The server's log, `~/.ollama/logs/server.log` for the app's own server | By its docs, where to look when something fails. Probably a line for each request | Not checked: which model, which program asked, tokens |
| The running process | That `ollama run <model>` is open, since when, and in which folder | What is said |

Nothing here touches what 09 is building, so it can run beside it.

So a terminal chat can be seen while it is open and not read afterwards. That is thin but true, and it is what the home screen is for: what is running now. It is small enough for the first version, as the last agent work in it.

`ollama launch claude` starts Claude Code with an Ollama model. Those sessions already appear under Claude, and stay there. What it starts for other agents shows when those agents have a plugin.

## Out of scope

Prompts and replies. The prompt history file: its lines have no time and can't be tied to a chat. One-off prompts, `ollama run <model> "…"`. Requests from other programs, until someone has read the server's log and found it useful. Windows, for now.

## Task 18.0: Look at a real terminal first (person, with Claude)

On a Mac, open `ollama run` with a model, and the bare `ollama` command. Note how each looks in `ps`, and whether `lsof` gives the folder. Write down the form, never the contents. If bare `ollama` opens a chat too, 18.2 has to know it.

## Job 18.2: `ollama/cli`

**Needs:** 18.0. **Files:** `core/process-watch.ts` and test, `plugins/ollama/{operator.plugin.json,index.ts,cli.ts}` and test, `plugins/support.json`, `docs/supported-agents.md`

**Build**
- `core/process-watch.ts` knows no agent. Ticket 19 uses it too.
  - `parseProcesses(output: string): { pid: number; startedAt: string; terminal: boolean; command: string }[]`, from `ps` for the person's own processes.
  - `trackProcesses(previous, now)` keeps a process that has gone as `ended`, with the time it was last seen.
  - `folderOf(pid)`, from `lsof`, asked once for each process. No answer means no folder.
- Agent `ollama`, sigil `O`. Platform `ollama/cli`, surface `cli`, macOS and Linux. It has no network access.
- Match `ollama run <model>` in a terminal, with options but no prompt. Keep only the model's name: the rest of a command line can hold a prompt, so it is dropped before anything is stored or logged.
- `nativeId` is `run-<pid>-<start time>`. The title is the model's name, `kind` is `chat`, `badges` is `['CLI']`, `models` has the model, and `contextMissing` is `not-recorded`. There is no `continueCommand`: a closed chat can't be picked up again.
- `running` while the process is there. Operator can't tell a working chat from a waiting one, and `limits` says so.
- Ended chats are kept in the plugin's `dataDir` for 30 days.
- `limits`: "Seen only while Operator's window is open." (Scans stop while it is hidden.) "Ollama records no prompts or tokens for these chats."

**Tests**
- The contract test kit passes.
- `parseProcesses` handles paths with spaces. `ollama serve`, `ollama pull` and another program with "ollama" in its path aren't sessions.
- A prompt in the arguments never reaches the record, the stored file or the log.
- A reused pid with a new start time is a new session.
- Operator closed and opened again during a chat finds the same session.
- `ps` or `lsof` failing keeps the last sessions, marked stale, and starts no second copy.

**Done when:** tests pass, and a real `ollama run` appears within 10 seconds and shows as ended after it closes.

## Task 18.3: Try it (person)

Use `ollama run` for a day with Operator open. Is a model's name and folder worth a stream?

## Job 18.1: `ollama/desktop` (after the first version)

Only once someone who uses the Ollama app can try it. Look at a real database before writing code: Ollama changes its tables often. `node:sqlite` works in Electron 45.8.3; a packaged build is still to be checked.

**Files:** `plugins/ollama/{operator.plugin.json,index.ts,desktop.ts,db.ts}` and tests, `plugins/ollama/fixtures/make-db.ts`

**Build**
- Agent `ollama`, sigil `O`. Platform `ollama/desktop`, surface `desktop`, for macOS and Windows. Access: reads the database, network `127.0.0.1` only.
- Read with `node:sqlite`, opened read-only. First check that Electron's Node has it in a packaged build. If it doesn't, stop and ask: a SQLite library is a new dependency.
- Find the database's exact file name in Ollama's source (`AppDatabasePath`) or on a real machine before writing the path.
- `scan` reads the tables `chats`, `messages` and `tool_calls`: title, `folder` as `cwd`, times, prompt count, last prompt, models and tool names. Never read `attachments`. Leave out archived chats.
- `status`: `running` if a message changed in the last 30 seconds. `idle` if its model is loaded, from `/api/ps`. Otherwise `ended`. If the server doesn't answer, `unknown` in place of the last two.
- A setting in the manifest, `port`, of type `text`: the port Ollama's server uses, 11434 by default. adam chose this from gridwatch's settings (2026-12-31). Only the port: the address is always `127.0.0.1`. Anything but a whole number from 1 to 65535 is never used, and counts as no answer. Its help text says which numbers work, and that `OLLAMA_HOST` is where Ollama's own port is set.
- `badges` is `['DESKTOP']`. `limits` says there are no tokens or context use. There is no `continueCommand`.
- `kind` is `coding` for a chat with a folder and `chat` without. One `tools` thread, when there are tool calls.
- `detail` gives prompts and tools. `contextMissing` is `not-recorded`.
- The database has a `schema_version`; it was 20 when this was written. Check the columns the plugin needs, not the number. If one is missing, `detect` says `unreadable`.

**Tests** (the fixture script writes a small database with invented chats)
- The contract test kit passes.
- A chat with a folder is `coding`, and its tools are listed. An archived chat is absent.
- A database without the `folder` column still gives chats. One without `messages` is `unreadable`.
- A scan while another connection is writing neither fails nor blocks the writer, and leaves the database unchanged.
- No database: `not-installed`. A database with no chats: `no-data`.
- Something else answering on the port is treated as no answer.
- With `port` set to 11500, only 11500 is asked. With `0`, `70000`, `abc` or `example.com:80`, nothing is asked, and chats still show.

**Done when:** tests pass, and only `plugins/ollama/`, `plugins/support.json`, `docs/supported-agents.md` and the empty folder in `e2e/app.ts` have changed.
