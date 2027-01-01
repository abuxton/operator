# Ollama

Shows the Ollama chats you have open in a terminal, and what Ollama's server on this computer is doing, whichever program uses it.

## What you see

- **Ollama in a terminal:** each open `ollama run`, with its model, its folder and when it started. Once closed, it stays as ENDED for 30 days.
- **Ollama server:** one session for each day that it was used, with the models that were loaded and, from Ollama 0.41, the requests and tokens. It is RUNNING while it answers, IDLE while a model is loaded, and ENDED otherwise. Days stay for 30 days.
- **Skills:** those that Ollama's agent would load, your own and your projects'. If two have one name, Ollama uses the project's, and the one in Ollama's folder before the one in `.agents`. Both show here.

## How it works

Ollama keeps no record of its terminal chats. So Operator looks through your running programs for them, and asks the system which folder each was opened in.

It asks the server which models are loaded, and for its counts. These go back to 0 whenever the server restarts, so Operator adds up the rises itself. It only ever asks: it never loads a model, keeps one loaded or changes a setting.

<!-- facts -->
<!-- Written by `npm run docs:plugins` from operator.plugin.json. Change that, not this part. -->

### What to install

For **Everything from Ollama**:

- **Ollama**. Operator shows its chats and its server. Without it there is nothing to show.

  Install it with Homebrew, or download it. If you already have it from Homebrew, this command updates it to the newest version. [More about it](https://ollama.com/download)

  ```
  brew install ollama
  ```

  To undo it: Stop its server first, then remove it the way you installed it. This is for Homebrew. The models you downloaded stay in \~/.ollama.

  ```
  brew uninstall ollama
  ```

For **Ollama server (macOS and Linux only)**:

- **Ollama 0.41 or later** (optional). It counts requests and tokens. With an older one, only the models in use show.

  On 1 January 2027 it was still being tested, so updating may not bring it yet. With Homebrew, update Ollama and then restart its server. [More about it](https://github.com/ollama/ollama/releases)

  ```
  brew upgrade ollama
  ```

  To undo it: Homebrew has no simple way back to an older Ollama.

### Changes to your computer

For **Everything from Ollama**:

- **Ollama's server running**. Chats in a terminal need it to start, and its usage shows only while it runs. Without it, Operator still shows what it saw before.

  With Homebrew, this starts it now and each time you log in. To start it only once, run ollama serve in a terminal instead.

  ```
  brew services start ollama
  ```

  To undo it: This stops it, and it no longer starts when you log in. If you ran ollama serve, press Ctrl+C there.

  ```
  brew services stop ollama
  ```

### Settings

They are in Operator, under PLUGINS.

| Setting | For | What it does | Default |
|---|---|---|---|
| Port | Ollama server | Where Ollama's server listens on this computer: a whole number from 1 to 65535. Ollama uses 11434, unless OLLAMA\_HOST was set to something else when it started. | 11434 |

### What it can't show

- Ollama in a terminal: It names the model of a chat opened with ollama run. One opened from Ollama's own menu shows as "Ollama menu or chat", because nothing tells which it is.
- Ollama in a terminal: A chat is seen only while Operator's window is open, or its icon is in a Mac's menu bar.
- Ollama in a terminal: Prompts and tokens don't show, because Ollama keeps no record of them for each chat.
- Ollama in a terminal: Operator can't tell a chat that is answering from one that is waiting, so every open chat is RUNNING.
- Ollama in a terminal: Ollama uses skills from version 0.32.2. With an older one they show here, but do nothing.
- Ollama in a terminal: If OLLAMA\_SKILLS or XDG\_CONFIG\_HOME moves your skills, they can be missing, because an app opened from the Dock doesn't see variables from your shell.
- Ollama server: Requests and tokens need Ollama 0.41 or later. Before that, only the models in use show.
- Ollama server: Totals start when Operator first looks. What was used while Operator was closed counts on the day it looks again.
- Ollama server: Ollama doesn't say which program used it, and what another agent does with an Ollama model counts there and here.
- Ollama server: Requests to Ollama's cloud models aren't counted.
- Ollama server: Each time Operator looks at the loaded models, Ollama adds a line to its own log.

### What it uses

- Reads: The list of your running programs
- Reads: The folder each Ollama chat was opened in
- Reads: `~/.ollama/skills`
- Reads: `~/.agents/skills`
- Reads: .ollama/skills and .agents/skills in your projects
- Network: Ollama's server on this computer, to read and never to change: 127.0.0.1
- Variable: `OLLAMA_SKILLS`. The folder with your own Ollama skills.
- Variable: `XDG_CONFIG_HOME`. Your own Ollama skills are in ollama/skills there, when OLLAMA\_SKILLS is empty.

<!-- /facts -->

## Your data

Nothing leaves your computer. Operator asks only the server at `127.0.0.1`, and saves what it saw in its own folder: models, folders, times and counts.

The command line of `ollama run` can hold a prompt. Operator takes the model's name from it and drops the rest before anything is saved or logged. Ollama's `OLLAMA_DEBUG_LOG_REQUESTS` saves whole prompts. Operator doesn't need it, so leave it off.

## If something is wrong

- **Not found on this computer.** Operator looks for the folder `~/.ollama`, which Ollama makes when it first runs. Start Ollama once, then choose CHECK AGAIN.
- **The server isn't running.** Start it as shown above. If it uses another port, because `OLLAMA_HOST` was set when it started, set Port in PLUGINS to the same one.
- **There are no requests or tokens.** See which version you have with `ollama --version`. They need 0.41 or later.
- **A chat is missing.** It has to be open in a terminal while Operator's window is open, or its icon is in a Mac's menu bar. `ollama run` with a question after the model answers and stops, so it isn't listed.
