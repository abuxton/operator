# Which agents Operator can watch

<!-- Written by `npm run docs:agents` from the plugins and plugins/support.json. Change those, not this page. -->

PLUGINS, in the app, shows the same list, and says which of these are on your computer.

## Works now

| Agent | Status | What to know |
|---|---|---|
| Claude Code | WORKS |  |
| Copilot CLI | WORKS |  |

## No plugin yet

| Agent | Status | Why | What to do instead |
|---|---|---|---|
| Claude desktop | PLANNED | Its project names and chat labels are being added. | Coding sessions started in the desktop app already show, with those of Claude Code. |
| Ollama app | PLANNED | Its chats will show without token counts, because the app doesn't record any. |  |
| Ollama in a terminal | PLANNED | A chat with ollama run will show only while it runs, because Ollama keeps no record of these chats. |  |
| Apple's on-device model, through the apfel server | PLANNED | Requests and rough token counts will show. Prompts won't, and neither will the app that asked, because apfel records neither. |  |
| Apple's on-device model, in an apfel chat | PLANNED | It will show only while it runs, because apfel saves no chats. |  |
| Apple's on-device model, one-off apfel prompts | CAN'T | They finish in seconds and leave no record. Checked on 2026-12-31. | Use the apfel server once Operator can watch it. It keeps a log. |
| Claude Code in the cloud | PLANNED | It comes after the first version. Anthropic documents no way yet for a program to list your own cloud sessions. | See them at claude.ai/code. |
| Apple's fm tool | PLANNED | It comes after the first version. It saves chats, but the format still needs checking. |  |
| Codex CLI | NOT YET | Nobody has checked what Operator could read from it. |  |
| Gemini CLI | NOT YET | Nobody has checked what Operator could read from it. |  |
| Cursor | NOT YET | Nobody has checked what Operator could read from it. |  |
| OpenCode | NOT YET | Nobody has checked what Operator could read from it. |  |

PLANNED is on the way. NOT YET means that it may be possible, but nobody has looked. CAN'T means that someone has, and it leaves nothing to read.

For these agents Operator checks only whether their folder exists. It reads nothing in it.

If yours isn't here, [ask for it](https://github.com/abuxton/operator/issues/new?title=Agent%20support%3A%20).
