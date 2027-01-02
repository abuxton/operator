# Claude

Shows your Claude Code sessions, wherever you started them: a terminal, VS Code or the Claude desktop app. Sessions from the desktop app get their titles from there.

## What you see

- Every session that Claude Code has a transcript of, with its title, folder, branch, models, prompts, tools, tokens and how full its context got.
- Whether it is running now. IDLE means that it isn't open, but something happened in the last 10 minutes.
- Its subagents, tools, files and skills.
- Where it was used last, whose turn it is, and what it is doing now, such as editing a file or running a command.
- A tag for where it was used: CLI, VS CODE, DESKTOP, PROJECT, CHAT, SDK or CLOUD.
- The skills that Claude Code would load: your own, your projects', your organisation's, those of plugins that are switched on, and those of your claude.ai account. Skills built into Claude Code aren't files, so they don't show.
- The plugins that you installed, for everything or for a project. You can install, update and remove them too, and read what is in one first.
- A command that carries the session on in a terminal. Operator only copies it.

Claude Code deletes old transcripts by itself. Operator keeps the numbers of those sessions, which you can see under TOKENS and ACTIVITY, but not what was said.

## How it works

Claude Code writes a transcript of each session in its data folder. Operator reads those, and reads one again only when it has changed. A small file for each running session says what is open.

The Claude desktop app runs Claude Code, so its sessions are in the same folder. The app's own files only add titles and tags. That is why Claude desktop needs Claude Code switched on here in PLUGINS.

Plugins are installed, updated and removed by Claude Code itself, with its command `claude plugin`. Operator shows you the command before it runs. It first fetches the plugin into a folder of its own, where Claude Code doesn't look, so that you can read it. Afterwards it compares what was installed with what you read. Operator never writes to Claude Code's files itself. If it can't find `claude`, put its path in the setting **Claude Code program**.

A marketplace that is a folder on your computer is different: Claude Code reads its plugins where they are. What changes there later counts at once, without another look.

<!-- facts -->
<!-- Written by `npm run docs:plugins` from operator.plugin.json. Change that, not this part. -->

### What to install

For **Claude Code**:

- **Claude Code**. Operator shows the sessions that Claude Code records. Without it there are none, unless the Claude desktop app or the VS Code extension has run it.

  Install it with Homebrew, or in one of the other ways on its page. If you already have it from Homebrew, this command updates it to the newest version. Then run claude in a project's folder and sign in. It needs a paid Claude plan or an API account. [More about it](https://code.claude.com/docs/en/setup)

  ```
  brew install --cask claude-code
  ```

  To undo it: Remove it the way you installed it. This is for Homebrew. Your sessions stay in \~/.claude.

  ```
  brew uninstall --cask claude-code
  ```

For **Claude desktop (macOS only)**:

- **The Claude desktop app**. It gives the titles of the sessions you start in it. Without it, Claude Code's own sessions still show.

  Download it, open the file, and start Claude from your Applications folder. [More about it](https://claude.com/download)

  To undo it: Quit Claude, then move it from Applications to the Bin. What it saved stays in \~/Library/Application Support/Claude.

### Changes to your computer

None needed.

### Settings

They are in Operator, under PLUGINS.

| Setting | For | What it does | Default |
|---|---|---|---|
| Claude data folder | Claude Code | Leave empty to use CLAUDE\_CONFIG\_DIR, or .claude in your home folder. |  |
| Claude Code program | Claude Code | The whole path of claude, if Operator doesn't find it by itself. It is only used to install, update and remove plugins. |  |

### What it can't show

- Claude desktop: It names and marks sessions that Claude Code lists, so it needs Claude Code switched on.
- Claude desktop: Chat and Cowork use the skills in your claude.ai account. Operator sees only those that Claude Code has copied to this computer, and only claude.ai can change them.
- Claude desktop: The skills that come with Claude desktop itself are in the app, so they don't show.

### What it uses

- Reads: `~/.claude/projects`
- Reads: `~/.claude/sessions`
- Reads: `~/.claude/skills`
- Reads: `~/.claude/settings.json`
- Reads: `~/.claude/plugins`
- Reads: .claude/skills, .claude/settings.json and .claude/settings.local.json in your projects
- Reads: `/Library/Application Support/ClaudeCode/.claude/skills`
- Reads: `~/Library/Application Support/Claude/claude-code-sessions`
- Reads: `~/Library/Application Support/Claude/Local Storage`
- Runs: `claude`, 2.1.289 or later. Installs, updates and removes Claude Code's plugins when you ask for it, after showing you the command. Claude Code then changes its own settings and its plugins folder, or .claude/settings.json in the project that you chose.
- Variable: `CLAUDE_CONFIG_DIR`. Claude Code's data folder, when the setting is empty. An app opened from the Dock doesn't see variables from your shell, so use the setting there.

<!-- /facts -->

## Your data

Nothing in Claude's folders is ever changed, and nothing leaves your computer. Transcripts hold your prompts and Claude's answers. Operator shows your prompts in the session's details, and never writes them to its log.

## If something is wrong

- **Not found on this computer.** Start one session with `claude`, then choose CHECK AGAIN. If your data is in another folder, set Claude data folder in PLUGINS.
- **The data folder is right in a terminal, but not in the app.** An app opened from the Dock doesn't see `CLAUDE_CONFIG_DIR`. Use the setting.
- **Desktop sessions have no titles.** See that both Claude Code and Claude desktop are switched on in PLUGINS.
- **Sessions are missing.** PLUGINS says how many couldn't be read, and the log there names them.
