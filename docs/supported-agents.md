# Which agents Operator can watch

<!-- Written by `npm run docs:agents` from the plugins and plugins/support.json. Change those, not this page. -->

PLUGINS, in the app, shows the same list, and says which of these are on your computer.

## Works now

Each name leads to what it needs, what it reads and what to do if something is wrong.

| Agent | Status | What to know |
|---|---|---|
| [Apple's fm chat](../plugins/apple/README.md) | LIMITED | macOS only. Tokens, context and the time of each message don't show, because fm doesn't record them. The folder shows only for a chat that was open while Operator was. With several open at once, only ones opened with --resume have it. Nothing says which saved chat is open, unless it was opened with --resume. So RUNNING goes to the ones that changed last. Operator can't tell a chat that is answering from one that is waiting for you. Questions asked with fm respond don't show, because fm doesn't save them by itself. |
| [Claude Code](../plugins/claude/README.md) | WORKS |  |
| [Claude desktop](../plugins/claude/README.md) | LIMITED | macOS only. It names and marks sessions that Claude Code lists, so it needs Claude Code switched on. Chat and Cowork use the skills in your claude.ai account. Operator sees only those that Claude Code has copied to this computer, and only claude.ai can change them. The skills that come with Claude desktop itself are in the app, so they don't show. |
| [Codex CLI](../plugins/codex/README.md) | LIMITED | Codex doesn't record when it asks for your permission. A session that waits for your yes looks as if it is working, and the white rabbit doesn't show. It does show for a question that Codex asks you. An open Codex is matched to a session by its folder. If you resume a session, or start Codex with another folder, it can show as IDLE or ENDED until you ask something. Skills from Codex's plugins and the ones that come with Codex don't show. Neither does which skills you switched off. Codex records what each request used, but not what it cost. |
| [Copilot CLI](../plugins/copilot/README.md) | LIMITED | Skills in folders named by COPILOT_SKILLS_DIRS can be missing, because an app opened from the Dock doesn't see variables from your shell. Folders in Copilot's own settings do show. Skills that VS Code adds from ~/.claude/skills, from its setting chat.agentSkillsLocations or from extensions don't show under Copilot. |
| [Grok CLI](../plugins/grok/README.md) | LIMITED | Grok lists only the sessions in its own terminal screen as open. One that another program runs, such as an editor, counts as running only while it works. Skills from Grok's plugins, from folders that its settings add, and the ones that come with Grok don't show. Neither do its slash commands, or which skills you switched off. Grok doesn't record its own version in a session. |
| [Ollama in a terminal](../plugins/ollama/README.md) | LIMITED | macOS and Linux only. It names the model of a chat opened with ollama run. One opened from Ollama's own menu shows as "Ollama menu or chat", because nothing tells which it is. A chat is seen only while Operator's window is open, or its icon is in a Mac's menu bar. Prompts and tokens don't show, because Ollama keeps no record of them for each chat. Operator can't tell a chat that is answering from one that is waiting, so every open chat is RUNNING. Ollama uses skills from version 0.32.2. With an older one they show here, but do nothing. If OLLAMA_SKILLS or XDG_CONFIG_HOME moves your skills, they can be missing, because an app opened from the Dock doesn't see variables from your shell. |
| [Ollama server](../plugins/ollama/README.md) | LIMITED | macOS and Linux only. Requests and tokens need Ollama 0.41 or later. Before that, only the models in use show. Totals start when Operator first looks. What was used while Operator was closed counts on the day it looks again. Ollama doesn't say which program used it, and what another agent does with an Ollama model counts there and here. Requests to Ollama's cloud models aren't counted. Each time Operator looks at the loaded models, Ollama adds a line to its own log. |
| [OpenCode CLI](../plugins/opencode/README.md) | LIMITED | OpenCode doesn't record when it asks for your permission. A session that waits for your yes looks as if it is working. The white rabbit shows only for a question that OpenCode asks you. An open OpenCode is matched to a session by its folder. If you go back to an earlier session, it can show as IDLE or ENDED until you ask something. How full the context is doesn't show, because OpenCode doesn't record how much the model can hold. The branch and the repository aren't recorded. Skills that opencode.json adds from other folders or addresses don't show. Neither do the ones that come with OpenCode, or skills that are a single file without a folder. |
| [Pi CLI](../plugins/pi/README.md) | LIMITED | Pi never asks for permission and has no tool to ask you a question, so the white rabbit doesn't come for it. If an extension asks you something, the session looks as if it is working. An open Pi is matched to a session by its folder. A session that you resume can show as IDLE or ENDED until you ask something, and one opened from another folder whenever it isn't working. How full the context is shows only for models in the list that Pi downloads. For others there are only the tokens. The branch, the repository and Pi's version aren't recorded. What a subagent from an extension did shows only if the extension writes it down. Skills from Pi's packages and settings don't show, and neither do skills that are a single file without a folder. |

## No plugin yet

| Agent | Status | Why | What to do instead |
|---|---|---|---|
| Ollama app | PLANNED | It comes after the first version. Its chats will show without token counts, because the app doesn't record any. |  |
| apfel server (Apple's on-device model) | PLANNED | It comes after the first version. Requests and rough token counts will show. Prompts won't, and neither will the app that asked, because apfel records neither. |  |
| apfel chat (Apple's on-device model) | PLANNED | It comes after the first version. It will show only while it runs, because apfel saves no chats. |  |
| One-off apfel prompts (Apple's on-device model) | CAN'T | They finish in seconds and leave no record. Checked on 2026-12-31. | Use the apfel server once Operator can watch it. It keeps a log. |
| Claude Code in the cloud | PLANNED | It comes after the first version. Anthropic documents no way yet for a program to list your own cloud sessions. | See them at claude.ai/code. |
| Other apps that use Apple's on-device model | CAN'T | No record of it was found that Operator could read. Checked on 2027-01-01. | Chat in the terminal with fm chat, which saves its chats. |
| Gemini CLI | NOT YET | Nobody has checked what Operator could read from it. |  |
| Cursor | NOT YET | Nobody has checked what Operator could read from it. |  |

PLANNED is on the way. NOT YET means that it may be possible, but nobody has looked. CAN'T means that someone has, and it leaves nothing to read.

For these agents Operator checks only whether their folder or program is there. It never opens it.

If yours isn't here, [ask for it](https://github.com/abuxton/operator/issues/new?title=Agent%20support%3A%20).
