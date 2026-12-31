# 18: Ollama plugin

**Needs:** 04, 20. **Spec:** sections 4.4, 4.5, 4.10.

## Outcome

Chats in the Ollama app appear as sessions with their folder, model, prompts and tools. An `ollama run` in a terminal shows as running while it runs.

## Approach

What Ollama records was read from its source and docs on 2026-12-31:

| Where | What is there | What isn't |
|---|---|---|
| The app's SQLite database, in `~/Library/Application Support/Ollama` on macOS and `%LOCALAPPDATA%\Ollama` on Windows | Chats with title, folder and times. Messages with model and times. Tool calls | Tokens, context use, cost |
| `~/.ollama/history` | The last prompts typed into `ollama run` | Times, replies, or which chat each belongs to |
| `GET /api/ps` on `127.0.0.1:11434` | Models loaded now, and when each unloads | Who is using them |

So the app is a full platform, and the terminal is a limited one that only sees running processes. One app chat is one session.

`ollama launch claude` starts Claude Code with an Ollama model. Those sessions already appear under Claude, and stay there.

## Out of scope

Reading the prompt history file: its lines can't be tied to a session. Tokens, until Ollama records them. Archiving or deleting chats: the database belongs to the app. Linux app data: there is no Linux app.

## Job 18.1: `ollama/desktop`

**Files:** `plugins/ollama/{operator.plugin.json,index.ts,desktop.ts,db.ts}` and tests, `plugins/ollama/fixtures/make-db.ts`

**Build**
- Agent `ollama`, sigil `O`. Platform `ollama/desktop`, surface `desktop`, for macOS and Windows. Access: reads the database, network `127.0.0.1` only.
- Read with `node:sqlite`, opened read-only. First check that Electron's Node has it in a packaged build. If it doesn't, stop and ask: a SQLite library is a new dependency.
- Find the database's exact file name in Ollama's source (`AppDatabasePath`) or on a real machine before writing the path.
- `scan` reads the tables `chats`, `messages` and `tool_calls`: title, `folder` as `cwd`, times, prompt count, last prompt, models and tool names. Never read `attachments`. Leave out archived chats.
- `status`: `running` if a message changed in the last 30 seconds. `idle` if its model is loaded, from `/api/ps`. Otherwise `ended`. If the server doesn't answer, `unknown` in place of the last two.
- A setting in the manifest, `port`, of type `text`: the port Ollama's server uses, 11434 by default. adam chose this from gridwatch's settings (2026-12-31). Only the port: the address is always `127.0.0.1`. Anything but a whole number from 1 to 65535 is never used, and counts as no answer. Its help text says which numbers work, and that `OLLAMA_HOST` is where Ollama's own port is set.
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

**Done when:** tests pass, and only `plugins/ollama/` has changed.

## Job 18.2: `ollama/cli`

**Needs:** 18.1. **Files:** `plugins/ollama/cli.ts` and test, `core/process-watch.ts` and test

**Build**
- `core/process-watch.ts`: `parseProcesses(output: string): { pid: number; startedAt: string; command: string }[]`, and `trackProcesses(previous, now)`, which keeps a process that has gone as `ended`. It knows no agent. Ticket 19 uses it too.
- Each scan runs `ps` for the person's own processes. Match an interactive `ollama run <model>`. Keep only the model's name: the rest of a command line can hold a prompt.
- A session's `nativeId` is `run-<pid>-<start time>`. Its title is the model's name. Ended ones are kept in the plugin's `dataDir` for 30 days.
- The support list says: seen only while Operator is open, and without prompts or tokens.
- macOS and Linux only.

**Tests**
- `parseProcesses` handles paths with spaces, and `ollama serve` is not a session.
- A prompt in the arguments never reaches the record or the log.
- A reused pid with a new start time is a new session.

**Done when:** tests pass, and a real `ollama run` appears within 10 seconds and shows as ended after it closes.

## Task 18.3: Try it on your own chats (person)

Compare Operator with the Ollama app. Is every chat there? Are the folders right?
