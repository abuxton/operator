# 18: Ollama: terminal chats and live usage

**Needs:** 04, 20. **Spec:** sections 4.4, 4.5, 4.10.

## Outcome

While a chat with `ollama run` is open in a terminal, it falls in the rain and is listed under SESSIONS, with its model, its folder and how long it has been open. Once closed, it stays in the list as ended.

Operator also shows what Ollama's server is doing now, whichever program is using it, and keeps daily totals of it from then on.

## Approach

Rewritten on 2027-01-01. adam runs agents in a terminal wherever possible, with VS Code and Claude desktop as the exceptions **[adam]**. The first plan was mostly about the Ollama app, which isn't on the Mac we test on. So the terminal comes first, and the app moves to after the first version.

What Ollama leaves behind, from its source and docs:

| Where | What is there | What isn't |
|---|---|---|
| The app's SQLite database, in `~/Library/Application Support/Ollama` on macOS and `%LOCALAPPDATA%\Ollama` on Windows | Chats with title, folder and times. Messages with model and times. Tool calls | Tokens, context use, cost |
| `~/.ollama/history` | The last prompts typed into `ollama run` | Times, models, replies, or which chat each belongs to. It keeps the last 100 |
| `GET /api/ps` on `127.0.0.1:11434` | Models loaded now, and when each unloads | Who is using them |
| `GET /metrics` on the same address | Requests running and waiting, requests by result, and tokens in and out, added up for the server as a whole | Which model or program. Requests to Ollama's cloud models |
| The server's log, `~/.ollama/logs/server.log` for the app's own server | By its docs, where to look when something fails. Probably a line for each request | Not checked: which model, which program asked, tokens |
| The running process | That `ollama run <model>` is open, since when, and in which folder | What is said |

**`/metrics` comes with Ollama 0.41.** It was [merged](https://github.com/ollama/ollama/pull/20949) at the end of December 2026 and, on 1 January 2027, is only in the release candidates of 0.41.0. On the Mac we test on, with 0.40.25, it answers 404. So 18.4 must work without it, and gains the totals once Ollama is updated. `/api/usage` exists, but wants an Ollama account, so it isn't used.

**No Ollama setting makes usage permanent.** adam asked for one (2027-01-01). Ollama's list of environment variables has none for usage or chat history:

| Setting | What it does | Ours to suggest? |
|---|---|---|
| `OLLAMA_DEBUG_LOG_REQUESTS` | Writes whole requests, prompts included, to a temporary folder | No. Operator never asks for it and never reads what it writes |
| `OLLAMA_DEBUG` | More detail in the server's log | No. Nobody has found usage in it |
| `OLLAMA_KEEP_ALIVE` | How long a model stays loaded, 5 minutes by default | No. It changes memory use, not what is recorded |
| `OLLAMA_NOHISTORY` | Stops the list of typed prompts | No |

So Operator keeps the record itself: it notes how far the counters rose between two scans and adds that to the day (18.4).

A terminal chat can be seen while it is open and not read afterwards. That is thin but true, and it is what the home screen is for: what is running now. It is small enough for the first version, as the last agent work in it.

`ollama launch claude` starts Claude Code with an Ollama model. Those sessions already appear under Claude, and stay there. What it starts for other agents shows when those agents have a plugin.

## Out of scope

Prompts and replies. The prompt history file: its lines have no time and can't be tied to a chat. One-off prompts, `ollama run <model> "…"`. Which program made a request: Ollama doesn't say. Windows, for now.

Chats that can be read afterwards need another program to save them. Two do: Ollama's own app (18.1), and [oterm](https://github.com/ggozad/oterm), a terminal chat program that keeps its chats in SQLite. oterm isn't planned until adam says they would use it.

## Task 18.0: Look at a real terminal first (person, with Claude)

On a Mac, open `ollama run` with a model, and the bare `ollama` command. Note how each looks in `ps`, and whether `lsof` gives the folder. Write down the form, never the contents. If bare `ollama` opens a chat too, 18.2 has to know it.

Found on 2027-01-01 with Ollama 0.40.25:

- `ollama run <model>` shows as exactly that, with no child process. `lsof` gives its folder in about 30 ms, spaces included.
- Bare `ollama` opens a menu. A chat picked from it stays in the same process, and its line stays `ollama`. So nothing tells a menu from a chat, or gives the model. 18.2 lists it as "Ollama menu or chat", and `limits` says why.
- `/api/ps` gives each loaded model's name, size, `expires_at` and context length, and no counts.

Still open, for 18.4: whether `expires_at` moves each time a model is used.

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
- `limits`: "Seen only while Operator's window is open." (Scans stop while it is hidden.) "Ollama records no prompts or tokens for these chats." One opened from the bare `ollama` command has no model, because nothing tells its menu from a chat.

**Tests**
- The contract test kit passes.
- `parseProcesses` handles paths with spaces. `ollama serve`, `ollama pull` and another program with "ollama" in its path aren't sessions.
- A prompt in the arguments never reaches the record, the stored file or the log.
- A reused pid with a new start time is a new session.
- Operator closed and opened again during a chat finds the same session.
- `ps` or `lsof` failing keeps the last sessions, marked stale, and starts no second copy.

**Done when:** tests pass, and a real `ollama run` appears within 10 seconds and shows as ended after it closes.

## Job 18.4: `ollama/server`, live usage

**Needs:** 18.2. It can be built before 23.1, which then adds its requirements and document. **Files:** `plugins/ollama/{operator.plugin.json,index.ts,server.ts}` and test, `plugins/support.json`, `docs/supported-agents.md`

adam said yes to this on 2027-01-01. It fits the contract as it is.

**Build**
- Platform `ollama/server`, surface `other`, macOS and Linux. Network: `127.0.0.1` only. It sends `GET` requests and nothing else, with a 2-second limit and a 1 MB cap, and never loads a model.
- There is one session for each local day with a request or a loaded model. `nativeId` is `server-<date>`, the title is "Ollama server", `kind` is `chat`, `badges` is `['SERVER']`, and `contextMissing` is `not-recorded`. So it gets a stream, and TOKENS and ACTIVITY count it with no change outside the plugin.
- `models` are the ones `/api/ps` has listed that day. `promptCount` is the day's requests.
- `daily` has the rise in prompt and completion tokens since the last scan, added to that day. The last counters and the last 30 days are kept in `dataDir`. Ticket 09's store keeps older days.
- A counter lower than last time means the server restarted: count from 0 again. On the very first scan, the counters are only a starting point. After a gap with the server still running, the rise counts on the day it is seen.
- `running` while a request is running or waiting. `idle` while a model is loaded. Otherwise `ended`. Without `/metrics`, a model whose `expires_at` has moved since the last scan was just used, if 18.0 shows that this works. Otherwise a loaded model is `idle`.
- With the server off, there is nothing new and no error: PLUGINS says "Ollama's server isn't running." Earlier days stay.
- **Settings**, in PLUGINS: `port`, of type `text`, 11434 by default **[adam]**. The address is always `127.0.0.1`. Anything but a whole number from 1 to 65535 is never used, and its message says which numbers work. The help says that `OLLAMA_HOST` is where Ollama's own port is set.
- **Requirements and changes**, as `requires` in the manifest (23.1): how to start the server, and how to update Ollama if `/metrics` is missing. Each has its command and its undo, such as `brew services start ollama` and `brew services stop ollama`. Check both on a Mac first.
- `limits`: "Ollama doesn't say which program used it." "Another agent that uses an Ollama model is counted there and here." Without `/metrics`: "This version of Ollama doesn't report tokens."

**Tests**
- The contract test kit passes.
- Counters of 100, 250, then 40 after a restart add up to 190.
- A 404 from `/metrics` still gives the loaded models, and no tokens rather than 0.
- Another program answering on the port is treated as no server.
- With `port` set to 11500, only 11500 is asked. With `0`, `70000`, `abc` or `example.com:80`, nothing is asked.
- The server going off and on keeps the day's total. Midnight between two scans starts a new session.
- No request is anything but `GET`, or goes to another address.

**Done when:** tests pass, and on a real Mac a loaded model shows within 10 seconds.

## Task 18.3: Try it (person)

Use `ollama run` for a day with Operator open. Is a model's name and folder worth a stream? Is the server's?

## Job 18.1: `ollama/desktop` (after the first version)

Only once someone who uses the Ollama app can try it. Look at a real database before writing code: Ollama changes its tables often. `node:sqlite` works in Electron 45.8.3; a packaged build is still to be checked.

**Files:** `plugins/ollama/{operator.plugin.json,index.ts,desktop.ts,db.ts}` and tests, `plugins/ollama/__fixtures__/make-db.ts`

**Build**
- Agent `ollama`, sigil `O`. Platform `ollama/desktop`, surface `desktop`, for macOS and Windows. Access: reads the database, network `127.0.0.1` only.
- Read with `node:sqlite`, opened read-only. First check that Electron's Node has it in a packaged build. If it doesn't, stop and ask: a SQLite library is a new dependency.
- Find the database's exact file name in Ollama's source (`AppDatabasePath`) or on a real machine before writing the path.
- `scan` reads the tables `chats`, `messages` and `tool_calls`: title, `folder` as `cwd`, times, prompt count, last prompt, models and tool names. Never read `attachments`. Leave out archived chats.
- `status`: `running` if a message changed in the last 30 seconds. `idle` if its model is loaded, from `/api/ps`. Otherwise `ended`. If the server doesn't answer, `unknown` in place of the last two.
- It asks the server about loaded models through 18.4's code, with the same `port`.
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
- With the server off, or a port that can't be used, chats still show.

**Done when:** tests pass, and only `plugins/ollama/`, `plugins/support.json`, `docs/supported-agents.md` and the empty folder in `e2e/app.ts` have changed.
