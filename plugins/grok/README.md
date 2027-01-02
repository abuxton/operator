# Grok

Shows your Grok sessions from the terminal.

## What you see

- Each session with its name, folder, repository, branch, models, prompts, tools, tokens and how full its context got. Its cost shows too, if Grok wrote one down.
- Whether it is open now. IDLE means that it isn't, but something happened in the last 10 minutes.
- Its subagents, tools and files. What a subagent used counts for the session that started it.
- Whose turn it is, and what it is doing now, such as running a command. The white rabbit shows when Grok asks for your permission, asks you a question, or wants a yes to its plan.
- A tag: CLI, or HEADLESS for `grok -p`.
- A command that carries the session on in a terminal. Operator only copies it.
- The skills in your own folders and your projects'.

## How it works

Grok keeps a folder for each session, and writes there as things happen. Operator reads a file again only when it has changed.

Grok also keeps a list of the sessions that are open, with the number of the program that has each. After a crash the list isn't put right. So Operator looks at your running programs too, and counts a session as open only if that program is still there.

Grok writes down that it needs permission before it checks whether it may allow the step by itself. So the white rabbit comes a few seconds after the question.

When you fork a session, Grok copies its messages and its token counts into the new one. Operator counts them only for the first.

<!-- facts -->
<!-- Written by `npm run docs:plugins` from operator.plugin.json. Change that, not this part. -->

### What to install

For **Grok CLI**:

- **Grok CLI**. Operator shows the sessions that Grok records in its data folder. Without Grok there are none.

  Install it with the line from its guide, which downloads and runs xAI's installer. Then run grok and sign in, or give it an API key. [More about it](https://docs.x.ai/build/overview)

  ```
  curl -fsSL https://x.ai/cli/install.sh | bash
  ```

  To undo it: Its guide has no command for it. The program is in \~/.grok/bin, next to your sessions, so don't delete the whole folder if you want to keep those.

### Changes to your computer

None needed.

### Settings

They are in Operator, under PLUGINS.

| Setting | For | What it does | Default |
|---|---|---|---|
| Grok data folder | Grok CLI | Leave empty to use GROK\_HOME, or .grok in your home folder. |  |

### What it can't show

- Grok CLI: Grok lists only the sessions in its own terminal screen as open. One that another program runs, such as an editor, counts as running only while it works.
- Grok CLI: Skills from Grok's plugins, from folders that its settings add, and the ones that come with Grok don't show. Neither do its slash commands, or which skills you switched off.
- Grok CLI: Grok doesn't record its own version in a session.

### What it uses

- Reads: `~/.grok/sessions`
- Reads: `~/.grok/active_sessions.json`
- Reads: `~/.grok/skills`
- Reads: `~/.agents/skills, ~/.claude/skills and ~/.cursor/skills, where Grok looks too`
- Reads: .grok/skills, .agents/skills, .claude/skills and .cursor/skills in your projects and the folders above them
- Reads: The list of your running programs, while Grok says that a session is open
- Variable: `GROK_HOME`. Grok's data folder, when the setting is empty. An app opened from the Dock doesn't see variables from your shell, so use the setting there.

<!-- /facts -->

## Your data

Nothing in Grok's folder is ever changed, and nothing leaves your computer. Operator shows your prompts in the session's details, and never writes them to its log. Of your running programs it uses only their numbers and when they started, and keeps neither.

## If something is wrong

- **Not found on this computer.** Start one session with `grok`, then choose CHECK AGAIN. If your data is in another folder, set Grok data folder in PLUGINS.
- **The data folder is right in a terminal, but not in the app.** An app opened from the Dock doesn't see `GROK_HOME`. Use the setting.
- **A session in an editor shows as IDLE.** Grok lists only the sessions in its own screen as open. One in an editor shows as running while it works.
- **A tool or a file is missing.** What a subagent did isn't in the lists of the session that started it.
- **Sessions are missing.** PLUGINS says how many couldn't be read, and the log there names them.
