# 19: Apple's model, through apfel

**Needs:** 04, 20, 18.2. **Spec:** sections 4.4, 4.5, 4.10.

## Outcome

While a chat with Apple's on-device model is open in [apfel](https://github.com/Arthur-Ficial/apfel), it falls in the rain and is listed under SESSIONS, with its folder and how long it has been open. The app is plain about what apfel doesn't record.

## Approach

Rewritten on 2027-01-01. adam uses Apple's model through apfel, installed with Homebrew, and runs agents in a terminal wherever possible **[adam]**. So the chat comes first, and the server moves to after the first version. apfel's docs and source were read on 2026-12-31:

| Used as | What Operator can see | What it can't |
|---|---|---|
| Server, by `brew services start apfel` | A log line for each request, with time, result, duration and approximate tokens, in `/opt/homebrew/var/log/apfel.log`. `GET /health` gives the model, its context window and how many requests are active | Prompts, replies, or which app asked |
| `apfel --chat` | That it is running, and since when | What was said. apfel saves nothing unless `APFEL_HISTFILE` is set, and then only the prompts |
| One-off prompts, `apfel "…"` | Nothing. They finish in seconds and leave no record | Everything |

This is one small job on top of 18.2, because the process watcher is already there. It is worth having in the first version only with 18.2, never by itself.

If adam mostly uses one-off prompts, there is nothing to build: they leave no record, and the support list already says so.

## Out of scope

Prompts and replies. One-off prompts. Apple's own `fm` tool, which came with macOS 27 and does save chats, in `~/.fm/sessions`. As a terminal tool with real records, it may turn out to be the better source: look at its file format before building 19.1.

## Job 19.2: `apfel/cli`

**Needs:** 18.2. **Files:** `plugins/apfel/{operator.plugin.json,index.ts,cli.ts}` and test, `plugins/support.json`, `docs/supported-agents.md`

**Build**
- Agent `apfel`, named "Apple model (apfel)", sigil `A`. Platform `apfel/cli`, surface `cli`, macOS only. It has no network access.
- Uses `core/process-watch.ts` to find `apfel --chat`. First check on a Mac what a bare `apfel` does. Everything else follows 18.2: no arguments are kept, and ended chats are remembered for 30 days.
- The title is "Apple model". `limits` are 18.2's, in apfel's name.
- `apfel --serve` and one-off prompts aren't sessions here.

**Tests**
- The contract test kit passes.
- `apfel "a private question"` gives no session, and its text reaches neither the record nor the log. The same goes for `apfel --chat -s "private instructions"`, which is a session.
- `apfel --serve` isn't counted as a chat.

**Done when:** tests pass, and a real chat appears within 10 seconds.

## Task 19.3: Try it (person)

Is an open chat worth a stream when nothing in it can be shown?

## Job 19.1: `apfel/server` (after the first version)

Only if someone runs apfel as a server, for other programs to use.

**Files:** `plugins/apfel/{operator.plugin.json,index.ts,server.ts,log.ts}` and tests, `plugins/apfel/fixtures/`

**Build**
- Agent `apfel`, named "Apple model (apfel)", sigil `A`. Platform `apfel/server`, surface `other`, macOS only. Access: reads the log, network `127.0.0.1` only.
- Settings: the log's path and the server's port (default 11434).
- `parseLog(text: string): Request[]` for lines such as `[2026-12-31T10:00:00Z] POST /v1/chat/completions 200 812ms stream tokens=~143`. Lines it doesn't know are skipped. Read only what was added since the last scan, and start again if the file got shorter.
- `groupRequests(requests, gapMinutes = 30)`: each group is a session. `nativeId` is `server-<first request's time>`, `promptCount` is the number of requests, and tokens go in `daily` as an estimated total.
- `running` while `/health` reports an active request. `idle` while the server answers and the newest request is under 30 minutes old. Otherwise `ended`.
- Ollama's server uses the same port, 11434. Treat an answer as apfel's only if `/health` names its model, `apple-foundationmodel`. If something else answers, the reason is "Another server is using port 11434. If apfel runs on a different port, set it here."
- A server that asks for a token gives `unknown`, not an error. Operator never asks for the token.
- No log, but the server answers: `needs-setup`, "Start apfel with `brew services start apfel` so that it keeps a log."

**Tests**
- The contract test kit passes.
- Requests at 10:00, 10:20 and 11:00 make two sessions. An error line counts as a request and adds no tokens.
- A log cut in the middle of a line gives the same result once the rest arrives.
- An Ollama answer on the port isn't taken for apfel.
- apfel not installed, no log, and an empty log each give their own reason.

**Done when:** tests pass, and only `plugins/apfel/`, `plugins/support.json`, `docs/supported-agents.md` and `e2e/app.ts` have changed.

apfel's `--debug` mode does keep the last 1,000 requests with their text in memory, at `/v1/logs`. Operator doesn't use it: it would mean asking the person to run their server in a mode that exposes their prompts.
