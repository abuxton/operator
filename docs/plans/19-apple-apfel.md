# 19: Apple's model, through apfel

**Needs:** 04, 20. Best after 18, which adds the process watcher. **Spec:** sections 4.4, 4.5, 4.10.

## Outcome

Work done with Apple's on-device model through [apfel](https://github.com/Arthur-Ficial/apfel) shows in Operator: how busy its server is, and any chat that is open. The app is plain about what apfel doesn't record.

## Approach

Reviewed on 2027-01-01: on hold until adam says how they use apfel. As a server, build 19.1. In chat, build 19.2 with the process watcher from 18.2. For one-off prompts, drop this ticket from the first version: they leave no record, and the support list already says so.

adam uses Apple's model through apfel, installed with Homebrew **[adam]**. apfel is a command line tool with a chat, a one-off prompt mode and a local server. Its docs and source were read on 2026-12-31:

| Used as | What Operator can see | What it can't |
|---|---|---|
| Server, by `brew services start apfel` | A log line for each request, with time, result, duration and approximate tokens, in `/opt/homebrew/var/log/apfel.log`. `GET /health` gives the model, its context window and how many requests are active | Prompts, replies, or which app asked |
| `apfel --chat` | That it is running, and since when | What was said. apfel saves nothing unless `APFEL_HISTFILE` is set, and then only the prompts |
| One-off prompts, `apfel "…"` | Nothing. They finish in seconds and leave no record | Everything |

So this agent is **limited**, and the support list says so. A session for the server is a run of requests with no gap over 30 minutes, because the log has no conversations in it.

apfel's `--debug` mode does keep the last 1,000 requests with their text in memory, at `/v1/logs`. Operator doesn't use it: it would mean asking the person to run their server in a mode that exposes their prompts.

## Out of scope

Prompts and replies. One-off prompts. Apple's own `fm` tool, which came with macOS 27 and does save chats, in `~/.fm/sessions`: a good later platform once we have seen its file format. Other apps that use Apple's model, which keep their own records or none.

## Job 19.1: `apfel/server`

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

## Job 19.2: `apfel/cli`

**Needs:** 18.2, 19.1. **Files:** `plugins/apfel/cli.ts` and test

**Build**
- Uses `core/process-watch.ts` to find `apfel --chat`, and a bare `apfel` in a terminal. Same rules as 18.2: no arguments are kept, and ended chats are remembered for 30 days.
- `apfel --serve` and one-off prompts aren't sessions here.

**Tests**
- `apfel "a private question"` gives no session, and its text reaches neither the record nor the log.
- `apfel --serve` isn't counted as a chat.

**Done when:** tests pass, and a real chat appears within 10 seconds.

## Task 19.3: Try it (person)

Run the server for a day the way you normally use apfel. Is "a run of requests" a useful session, or would one a day be better?
