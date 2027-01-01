# 19: Apple's model

**Needs:** 04, 20, 18.2. **Spec:** sections 4.4, 4.5, 4.10.

## Outcome

Chats with Apple's on-device model fall in the rain and are listed under SESSIONS. Chats in Apple's own tool, `fm`, can still be seen after they are closed, and continued. The app is plain about what isn't recorded.

## Approach

Rewritten on 2027-01-01, after adam asked: "Can we do something with the apple model it self not just apfel. Apfel is a choice of tool" **[adam]**. macOS 27 comes with Apple's own command for the model, `fm`. It saves its chats, which apfel doesn't, so it becomes the main source.

From [its manual](https://keith.github.io/xcode-man-pages/fm.1.html) and [two](https://marchildmann.com/blog/apple-fm-cli-foundation-models-terminal/) [write-ups](https://eclecticlight.co/2026/10/10/try-on-device-ai-with-fm/). Nothing here has been checked on our Mac yet:

| Used as | What Operator can see | What it can't |
|---|---|---|
| `fm chat` | Chats saved as JSON in `~/.fm/sessions/`, each with a name. `fm chat --resume <name>` carries one on | Not known yet: whether the files have times, the model, the folder or token counts |
| `fm respond`, one-off | Nothing, unless the person adds `--save-transcript <file>` | Everything |
| `fm serve` | That it is running. `/health` and `/v1/models` answer. It prints each request with its tokens | Past requests, unless the person sends that output to a file |
| `apfel --chat` | That it is running, and since when | What was said. apfel saves nothing unless `APFEL_HISTFILE` is set, and then only the prompts |
| `apfel --serve` | A log line for each request, with time, result, duration and rough tokens, when run with `brew services` | Prompts, replies, or which app asked |
| Other apps that use Apple's model | Nothing | Everything. No setting was found that makes macOS record it, and its Apple Intelligence report leaves out what runs on the device |

What `fm` needs: macOS 27, Apple silicon, Apple Intelligence switched on, and Apple's terms accepted once with `sudo fm license`. No setting for saving chats is needed: `fm chat` always does. No logging setting was found.

## Out of scope

One-off prompts. Use by other apps. Starting a chat, a server or the model: Operator only reads. Counting tokens with `fm count-tokens`, which would mean running a program on the person's chats.

## Task 19.0: Look at real saved chats first (person, with Claude)

Asked for by adam on 2027-01-01. On a Mac with macOS 27, have a short invented chat in `fm chat`, close it and continue it. Write down the form, never anyone's contents:

- The macOS version, and whether `fm` works there. What each missing step says: Apple Intelligence off, terms not accepted.
- The names of the files, their keys, and which of these they hold: times, model, folder, tokens, tool use.
- When a file is written: after each answer, or on closing. Whether continuing changes the same file.
- How `fm chat` looks in `ps`, and what may be in a chat's name.

**If the Mac has an older macOS, or the files can't be read:** build 19.2 for the first version instead, and leave 19.4 for later.

## Job 19.4: `apple/fm`

**Needs:** 18.2, 19.0. **Files:** `plugins/apple/{operator.plugin.json,index.ts,fm.ts}` and test, `plugins/apple/fixtures/`, `plugins/support.json`, `docs/supported-agents.md`, `e2e/app.ts`

**Build**
- Agent `apple`, named "Apple's model", sigil `A`. Platform `apple/fm`, surface `cli`, macOS only. Reads `~/.fm/sessions`, writes nothing, no network. One agent holds `fm` and apfel, as Claude's holds its CLI and desktop app.
- Each saved chat is a session: `kind` is `chat`, the title is its name, and `badges` is `['CLI']`. Times come from the file's contents, or from the file system if it has none. Prompts, model and tools are shown if they are there. What isn't recorded is left out, never guessed, and `limits` says what.
- `running` while an `fm chat` process is open and this is the chat that changed last since it started. Otherwise `ended`. `core/process-watch.ts` finds the process, and keeps none of its arguments.
- An open `fm chat` that has saved nothing yet is a session like those of 18.2, until its file appears.
- `continueCommand` is `fm chat --resume <name>`, only for names of letters, digits, `.`, `_` and `-` that don't start with `-`. Other names get none.
- The model can be Apple's larger one in its private cloud, or any other provider the person added to `fm`. Show the name the file gives, and don't call a chat "on-device" unless the file says so.
- A file it doesn't know is counted with `ctx.unreadable`. If it knows none of them, the platform is `unreadable`.
- **Settings**, in PLUGINS: `dataDir`, of type `folder`, `~/.fm` by default.
- **Steps outside Operator**, shown as 20.4 describes, for someone without any chats:

| Step | Shown to the person | Undo |
|---|---|---|
| Apple Intelligence | Where it is in System Settings, and that it downloads a model | The same switch |
| Apple's terms | `sudo fm license`, that it asks for their password, and that they are agreeing to Apple's terms | None is documented, and Operator says so |
| First chat | `fm chat`, and that it saves what is said in `~/.fm/sessions` | How to delete a chat, once 19.0 has found out |

**Tests** (fixtures are invented chats in the form 19.0 found)
- The contract test kit passes.
- A continued chat stays one session. A file cut off half-way keeps the last good version.
- A chat named `x; rm -rf ~` has no continue command.
- No folder: `not-installed`, with the steps. An empty one: `no-data`.
- A file with unknown keys still shows. One of an unknown form is counted as unreadable.
- Nothing is written to `~/.fm`.

**Done when:** tests pass, and on a real Mac a chat shows within 10 seconds, stays after it closes, and opens again from its copied command.

## Job 19.2: `apple/apfel`, open apfel chats (optional)

A small addition on top of 18.2. It goes in the first version only if 19.4 can't. Otherwise it comes after, if adam still chats in apfel.

**Needs:** 18.2. **Files:** `plugins/apple/{operator.plugin.json,index.ts,apfel.ts}` and test, `plugins/support.json`, `docs/supported-agents.md`

**Build**
- Under agent `apple` (19.4). Platform `apple/apfel`, surface `cli`, macOS only. It has no network access.
- Uses `core/process-watch.ts` to find `apfel --chat`. First check on a Mac what a bare `apfel` does. Everything else follows 18.2: no arguments are kept, and ended chats are remembered for 30 days.
- The title is "Apple model". `limits` are 18.2's, in apfel's name.
- `apfel --serve` and one-off prompts aren't sessions here.

**Tests**
- The contract test kit passes.
- `apfel "a private question"` gives no session, and its text reaches neither the record nor the log. The same goes for `apfel --chat -s "private instructions"`, which is a session.
- `apfel --serve` isn't counted as a chat.

**Done when:** tests pass, and a real chat appears within 10 seconds.

## Task 19.3: Try it (person)

Chat in `fm` for a day with Operator open. Is anything missing that would make you keep using apfel instead?

## Job 19.1: `apple/apfel-server` (after the first version)

Only if someone runs apfel as a server, for other programs to use.

**Files:** `plugins/apple/{operator.plugin.json,index.ts,apfel-server.ts,apfel-log.ts}` and tests, `plugins/apple/fixtures/`

**Build**
- Under agent `apple` (19.4). Platform `apple/apfel-server`, surface `other`, macOS only. Access: reads the log, network `127.0.0.1` only.
- Settings, in PLUGINS: the log's path and the server's port (default 11434).
- `parseLog(text: string): Request[]` for lines such as `[2026-12-31T10:00:00Z] POST /v1/chat/completions 200 812ms stream tokens=~143`. Lines it doesn't know are skipped. Read only what was added since the last scan, and start again if the file got shorter.
- `groupRequests(requests, gapMinutes = 30)`: each group is a session. `nativeId` is `server-<first request's time>`, `promptCount` is the number of requests, and tokens go in `daily` as an estimated total.
- `running` while `/health` reports an active request. `idle` while the server answers and the newest request is under 30 minutes old. Otherwise `ended`.
- Ollama's server uses the same port, 11434. Treat an answer as apfel's only if `/health` names its model, `apple-foundationmodel`. If something else answers, the reason is "Another server is using port 11434. If apfel runs on a different port, set it here."
- A server that asks for a token gives `unknown`, not an error. Operator never asks for the token.
- No log, but the server answers: `needs-setup`, "Start apfel with `brew services start apfel` so that it keeps a log." It is shown as a step outside Operator (20.4), with `brew services stop apfel` to undo it.

**Tests**
- The contract test kit passes.
- Requests at 10:00, 10:20 and 11:00 make two sessions. An error line counts as a request and adds no tokens.
- A log cut in the middle of a line gives the same result once the rest arrives.
- An Ollama answer on the port isn't taken for apfel.
- apfel not installed, no log, and an empty log each give their own reason.

**Done when:** tests pass, and only `plugins/apple/`, `plugins/support.json`, `docs/supported-agents.md` and `e2e/app.ts` have changed.

apfel's `--debug` mode does keep the last 1,000 requests with their text in memory, at `/v1/logs`. Operator doesn't use it: it would mean asking the person to run their server in a mode that exposes their prompts.
