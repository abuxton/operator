# GitHub Copilot

Shows your GitHub Copilot sessions from the terminal, and the ones from VS Code that Copilot keeps in the same folder.

## What you see

- Each session with its title, folder, repository, branch, models, prompts, tools and, where Copilot recorded them, tokens and context.
- Whether it is running now. IDLE means that it isn't open, but something happened in the last 10 minutes.
- Its subagents, tools, files and skills.
- Where it was used last, whose turn it is, and what it is doing now, such as editing a file or running a command.
- A tag for where it was used: CLI or VS CODE.
- A command that carries the session on in a terminal. Operator only copies it.

## How it works

Copilot keeps a folder for each session, with a list of what happened in it. Operator reads that list, and reads it again only when it has changed. While an app has the session open, there is a small lock file beside it, which is how Operator knows that it is running.

How full the context got is in Copilot's logs, which it deletes after a while. Operator saves those figures, so they stay. A session from before the oldest log may have none.

<!-- facts -->
<!-- Written by `npm run docs:plugins` from operator.plugin.json. Change that, not this part. -->

### What to install

For **Copilot CLI**:

- **Copilot CLI, or Copilot in VS Code**. Operator shows the sessions that either of them records in Copilot's data folder. Without one there are none.

  For the terminal, install it with Homebrew, or in one of the other ways on its page. If you already have it from Homebrew, this command updates it to the newest version. Then run copilot and sign in. It needs a Copilot plan. VS Code brings its own copy, so it needs nothing more. [More about it](https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/install-copilot-cli)

  ```
  brew install --cask copilot-cli
  ```

  To undo it: Remove it the way you installed it. This is for Homebrew. Your sessions stay in \~/.copilot.

  ```
  brew uninstall --cask copilot-cli
  ```

### Changes to your computer

None needed.

### Settings

They are in Operator, under PLUGINS.

| Setting | For | What it does | Default |
|---|---|---|---|
| Copilot data folder | Copilot CLI | Leave empty to use COPILOT\_HOME, or .copilot in your home folder. |  |

### What it can't show

Nothing that we know of.

### What it uses

- Reads: `~/.copilot/session-state`
- Reads: `~/.copilot/logs`
- Variable: `COPILOT_HOME`. Copilot's data folder, when the setting is empty. An app opened from the Dock doesn't see variables from your shell, so use the setting there.

<!-- /facts -->

## Your data

Nothing in Copilot's folder is ever changed, and nothing leaves your computer. The saved token figures are in Operator's own folder, by session id, without titles or prompts. Operator shows your prompts in the session's details, and never writes them to its log.

## If something is wrong

- **Not found on this computer.** Start one session with `copilot`, then choose CHECK AGAIN. If your data is in another folder, set Copilot data folder in PLUGINS.
- **The data folder is right in a terminal, but not in the app.** An app opened from the Dock doesn't see `COPILOT_HOME`. Use the setting.
- **A chat from VS Code is missing.** Only chats that Copilot keeps in its own data folder can show. VS Code keeps some kinds elsewhere.
- **Sessions are missing.** PLUGINS says how many couldn't be read, and the log there names them.
