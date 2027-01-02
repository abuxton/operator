# OpenCode

Shows your OpenCode sessions from the terminal, from version 2 and from version 1.

## What you see

- Each session with its name, folder, models, prompts, tools and tokens. Its cost shows too, if OpenCode knows one.
- Whether it is open now. IDLE means that it isn't, but something happened in the last 10 minutes.
- Its subagents, tools and files. What a subagent used counts for the session that started it.
- Whose turn it is, and what it is doing now, such as running a command. The white rabbit shows when OpenCode asks you a question.
- A tag, ARCHIVED, for sessions that you archived.
- A command that carries the session on in a terminal. Operator only copies it.
- The skills in your own folders and your projects'.

## How it works

OpenCode keeps all its sessions in one database. Operator opens it only to read, and reads a session again only when it has changed.

OpenCode 2 has a program in the background that stays after you close the terminal. So Operator looks at your running programs. A session is open if an OpenCode in a terminal belongs to it, or if its turn isn't over and the OpenCode that began it is still there.

OpenCode 2 takes over the sessions of version 1 the first time it starts. Until then Operator shows them from where version 1 left them.

When you fork a session, OpenCode copies its messages into the new one. Operator counts them only for the first.

<!-- facts -->
<!-- Written by `npm run docs:plugins` from operator.plugin.json. Change that, not this part. -->

### What to install

For **OpenCode CLI**:

- **OpenCode**. Operator shows the sessions that OpenCode records in its database. Without OpenCode there are none.

  Install it with the line from its page, which downloads and runs its installer, or in one of the other ways there. Then run opencode and connect a provider. [More about it](https://opencode.ai/docs)

  ```
  curl -fsSL https://opencode.ai/v2/install | bash
  ```

  To undo it: It asks before it removes anything, and your sessions stay. Add --dry-run to only see what it would do.

  ```
  opencode uninstall
  ```

### Changes to your computer

None needed.

### Settings

They are in Operator, under PLUGINS.

| Setting | For | What it does | Default |
|---|---|---|---|
| OpenCode data folder | OpenCode CLI | Leave empty to use the folder opencode in XDG\_DATA\_HOME, or .local/share/opencode in your home folder. |  |

### What it can't show

- OpenCode CLI: OpenCode doesn't record when it asks for your permission. A session that waits for your yes looks as if it is working. The white rabbit shows only for a question that OpenCode asks you.
- OpenCode CLI: An open OpenCode is matched to a session by its folder. If you go back to an earlier session, it can show as IDLE or ENDED until you ask something.
- OpenCode CLI: How full the context is doesn't show, because OpenCode doesn't record how much the model can hold.
- OpenCode CLI: The branch and the repository aren't recorded.
- OpenCode CLI: Skills that opencode.json adds from other folders or addresses don't show. Neither do the ones that come with OpenCode, or skills that are a single file without a folder.

### What it uses

- Reads: `~/.local/share/opencode/opencode.db, and the files next to it with its newest changes`
- Reads: `~/.config/opencode/skill and ~/.config/opencode/skills`
- Reads: `~/.agents/skills and ~/.claude/skills, where OpenCode looks too`
- Reads: .opencode/skill, .opencode/skills, .agents/skills and .claude/skills in your projects and the folders above them
- Reads: The list of your running programs, and the folder that each OpenCode runs in
- Variable: `XDG_DATA_HOME`. The folder that OpenCode's data folder is in, when the setting is empty. An app opened from the Dock doesn't see variables from your shell, so use the setting there.
- Variable: `XDG_CONFIG_HOME`. The folder that OpenCode's settings folder is in, where its skills are.

<!-- /facts -->

## Your data

Nothing in OpenCode's folder is ever changed, and nothing leaves your computer. Operator shows your prompts in the session's details, and never writes them to its log. Of your running programs it uses only whether they are an OpenCode, when they started, their folder and the session they name, and keeps none of it.

The database also holds the keys of your providers. Operator doesn't read those.

## If something is wrong

- **Not found on this computer.** Start one session with `opencode`, then choose CHECK AGAIN. If your data is in another folder, set OpenCode data folder in PLUGINS.
- **The data folder is right in a terminal, but not in the app.** An app opened from the Dock doesn't see `XDG_DATA_HOME`. Use the setting.
- **No sessions, and you set `OPENCODE_DB`.** Operator looks for a database called `opencode.db`, or `opencode-` and a name, in the data folder. It doesn't find one that has another name.
- **The data can't be read.** A new version of OpenCode can keep it in a new form. Look for a newer Operator.
- **A tool or a file is missing.** What a subagent did isn't in the lists of the session that started it.
- **Sessions are missing.** PLUGINS says how many couldn't be read, and the log there names them.
