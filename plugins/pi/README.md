# Pi

Shows your Pi sessions from the terminal.

## What you see

- Each session with its name, folder, models, prompts, tools and tokens. Its cost shows too, if Pi knows one.
- Whether it is open now. IDLE means that it isn't, but something happened in the last 10 minutes.
- The files it changed, the skills it used, and how full the context is for models that Pi knows.
- Whether Pi is working or it is your turn, and what it is doing now, such as running a command.
- A command that carries the session on in a terminal. Operator only copies it.
- The skills in your own folders and your projects'.

## How it works

Pi writes one file for each session. Operator only reads them, and goes on from where it was when a file grows.

A session is open if a Pi in a terminal runs in its folder and was there when the session was last used. It is also open if its turn isn't over and a Pi was there when the turn began, such as one that an editor started.

When you fork or clone a session, Pi copies its messages into the new one. Operator counts them only for the first.

How much a model can hold isn't in the session. Operator takes it from the list of models that Pi downloads, so how full the context is can be a little off.

<!-- facts -->
<!-- Written by `npm run docs:plugins` from operator.plugin.json. Change that, not this part. -->

### What to install

For **Pi CLI**:

- **Pi**. Operator shows the sessions that Pi records in its folder. Without Pi there are none.

  Install it with npm. Then run pi, type /login and choose a provider. [More about it](https://pi.dev)

  ```
  npm install -g --ignore-scripts @earendil-works/pi-coding-agent
  ```

  To undo it: Your sessions stay in \~/.pi.

  ```
  npm uninstall -g @earendil-works/pi-coding-agent
  ```

### Changes to your computer

None needed.

### Settings

They are in Operator, under PLUGINS.

| Setting | For | What it does | Default |
|---|---|---|---|
| Pi folder | Pi CLI | Leave empty to use PI\_CODING\_AGENT\_DIR, or .pi/agent in your home folder. |  |
| Pi sessions folder | Pi CLI | Only if you told Pi to keep its sessions elsewhere. Leave empty to use PI\_CODING\_AGENT\_SESSION\_DIR, or sessions in the Pi folder. |  |

### What it can't show

- Pi CLI: Pi never asks for permission and has no tool to ask you a question, so the white rabbit doesn't come for it. If an extension asks you something, the session looks as if it is working.
- Pi CLI: An open Pi is matched to a session by its folder. A session that you resume can show as IDLE or ENDED until you ask something, and one opened from another folder whenever it isn't working.
- Pi CLI: How full the context is shows only for models in the list that Pi downloads. For others there are only the tokens.
- Pi CLI: The branch, the repository and Pi's version aren't recorded. What a subagent from an extension did shows only if the extension writes it down.
- Pi CLI: Skills from Pi's packages and settings don't show, and neither do skills that are a single file without a folder.

### What it uses

- Reads: `~/.pi/agent/sessions`
- Reads: `~/.pi/agent/models-store.json, for how much each model can hold`
- Reads: `~/.pi/agent/skills`
- Reads: `~/.agents/skills`
- Reads: .pi/skills in your projects, and .agents/skills there and in the folders above them
- Reads: The list of your running programs, and the folder that each Pi runs in
- Variable: `PI_CODING_AGENT_DIR`. Pi's folder, when the setting is empty. An app opened from the Dock doesn't see variables from your shell, so use the setting there.
- Variable: `PI_CODING_AGENT_SESSION_DIR`. The folder with Pi's sessions, when the setting is empty.

<!-- /facts -->

## Your data

Nothing in Pi's folder is ever changed, and nothing leaves your computer. Operator shows your prompts in the session's details, and never writes them to its log. Of your running programs it uses only whether they are a Pi, when they started and their folder, and keeps none of it.

Pi keeps the keys of your providers in `auth.json` and can have some in `models.json`. Operator doesn't read either.

## If something is wrong

- **Not found on this computer.** Start one session with `pi`, then choose CHECK AGAIN. If Pi's folder is somewhere else, set Pi folder in PLUGINS.
- **It works in a terminal, but not in the app.** An app opened from the Dock doesn't see `PI_CODING_AGENT_DIR` or `PI_CODING_AGENT_SESSION_DIR`. Use the settings.
- **Sessions are missing, and you chose another folder for them.** That can be with `--session-dir`, or as `sessionDir` in Pi's settings. Set Pi sessions folder in PLUGINS to the same one.
- **A session isn't there yet.** Pi writes its file when you ask the first thing. With `--no-session` it writes none.
- **Some sessions can't be read.** PLUGINS says how many, and the log there names them. A new version of Pi can keep them in a new form. Look for a newer Operator.
