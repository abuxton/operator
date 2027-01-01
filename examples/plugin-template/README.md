# Template agent

Shows the sessions of an agent that doesn't exist. Copy this folder to start a plugin of your own.

## What you see

- Each session with its title, folder, model, number of prompts and last prompt.
- The tokens of each day, under TOKENS and ACTIVITY.
- The skills it would load, for every project and in each one.
- A command that carries the session on in a terminal. Operator only copies it.

## How it works

The agent keeps one file for each session, with a line for everything that happens. Operator reads those files, and reads one again only when it has changed.

<!-- facts -->
<!-- Written by `npm run docs:plugins` from operator.plugin.json. Change that, not this part. -->

### What to install

For **Template agent CLI**:

- **Template agent**. Operator shows the sessions that it records. Without it there are none.

  Install it with Homebrew, then run plugin-template once. [More about it](https://example.com/install)

  ```
  brew install plugin-template
  ```

  To undo it: This removes the program. Your sessions stay in \~/.plugin-template.

  ```
  brew uninstall plugin-template
  ```

### Changes to your computer

None needed.

### Settings

They are in Operator, under PLUGINS.

| Setting | For | What it does | Default |
|---|---|---|---|
| Data folder | Template agent CLI | Leave empty to use PLUGIN\_TEMPLATE\_HOME, or .plugin-template in your home folder. |  |

### What it can't show

- Template agent CLI: Nothing it records says whether a session is open, so each one shows as UNKNOWN.

### What it uses

- Reads: `~/.plugin-template/sessions`
- Reads: `~/.plugin-template/skills`
- Reads: .plugin-template/skills in your projects
- Variable: `PLUGIN_TEMPLATE_HOME`. The agent's data folder, when the setting is empty. An app opened from the Dock doesn't see variables from your shell, so use the setting there.

<!-- /facts -->

## Your data

Nothing in the agent's folder is ever changed, and nothing leaves your computer. Operator shows your prompts in the session's details, and never writes them to its log.

## If something is wrong

- **Not found on this computer.** Start one session with the agent, then choose CHECK AGAIN. If its data is in another folder, set Data folder in PLUGINS.
- **Sessions are missing.** PLUGINS says how many couldn't be read, and the log on this page names their files.
