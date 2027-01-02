# Codex

Shows your Codex sessions from the terminal, and the ones from its editor extension and its app that Codex keeps in the same folder.

## What you see

- Each session with its name, folder, repository, branch, models, prompts, tools, tokens and how full its context got.
- Whether it is running now. IDLE means that no open Codex was found for it, but something happened in the last 10 minutes.
- Its subagents, tools, files and skills. What a subagent used counts for the session that started it.
- Whose turn it is, and what it is doing now, such as running a command.
- A tag for where it ran: CLI, EXEC for `codex exec`, VS CODE or DESKTOP. An archived session has ARCHIVED too.
- A command that carries the session on in a terminal. Operator only copies it.
- The skills in your own folders, your projects' and your organisation's.

## How it works

Codex writes a file for each session, line by line, as things happen. Operator reads it, and reads it again only when it has changed. It knows the older and the newer form of these files.

Codex has no record of which sessions are open. So Operator looks at your running programs: a Codex in the same folder, which was there when the session was last used, means that the session is open. Codex also has a background program that can carry a session on. While that runs and the session's turn isn't over, the session counts as running.

Codex doesn't write down that it is asking for your permission. Until you answer, its file looks the same as when a command takes long. Operator doesn't guess, so the session shows as working. When Codex asks you a question with its own question tool, that is written down, and the white rabbit shows.

<!-- facts -->
<!-- Written by `npm run docs:plugins` from operator.plugin.json. Change that, not this part. -->

### What to install

For **Codex CLI**:

- **Codex CLI**. Operator shows the sessions that Codex records in its data folder. Without Codex there are none.

  Install it with Homebrew, or in one of the other ways on its page. Then run codex and sign in, with a ChatGPT plan or an OpenAI API key. [More about it](https://developers.openai.com/codex/cli)

  ```
  brew install --cask codex
  ```

  To undo it: Remove it the way you installed it. This is for Homebrew. Your sessions stay in \~/.codex.

  ```
  brew uninstall --cask codex
  ```

### Changes to your computer

None needed.

### Settings

They are in Operator, under PLUGINS.

| Setting | For | What it does | Default |
|---|---|---|---|
| Codex data folder | Codex CLI | Leave empty to use CODEX\_HOME, or .codex in your home folder. |  |

### What it can't show

- Codex CLI: Codex doesn't record when it asks for your permission. A session that waits for your yes looks as if it is working, and the white rabbit doesn't show. It does show for a question that Codex asks you.
- Codex CLI: An open Codex is matched to a session by its folder. If you resume a session, or start Codex with another folder, it can show as IDLE or ENDED until you ask something.
- Codex CLI: Skills from Codex's plugins and the ones that come with Codex don't show. Neither does which skills you switched off.
- Codex CLI: Codex records what each request used, but not what it cost.

### What it uses

- Reads: `~/.codex/sessions`
- Reads: `~/.codex/archived_sessions`
- Reads: `~/.codex/session_index.jsonl`
- Reads: `~/.codex/skills`
- Reads: `~/.agents/skills`
- Reads: `/etc/codex/skills`
- Reads: .agents/skills and .codex/skills in your projects and the folders above them
- Reads: The list of your running programs, and the folder that each Codex runs in
- Variable: `CODEX_HOME`. Codex's data folder, when the setting is empty. An app opened from the Dock doesn't see variables from your shell, so use the setting there.

<!-- /facts -->

## Your data

Nothing in Codex's folder is ever changed, and nothing leaves your computer. Operator shows your prompts in the session's details, and never writes them to its log. Of your running programs it uses only which are Codex, when they started and in which folder. It keeps none of that.

## If something is wrong

- **Not found on this computer.** Start one session with `codex`, then choose CHECK AGAIN. If your data is in another folder, set Codex data folder in PLUGINS.
- **The data folder is right in a terminal, but not in the app.** An app opened from the Dock doesn't see `CODEX_HOME`. Use the setting.
- **A session is open, but shows as IDLE or ENDED.** Ask it something. Until then, nothing ties an open Codex to a session that you resumed from its list.
- **Codex waits for me, but there is no rabbit.** It probably asks for permission, which it doesn't record. Look in its terminal.
- **Sessions are missing.** PLUGINS says how many couldn't be read, and the log there names them.
