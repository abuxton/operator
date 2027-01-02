# Operator

[![Checks on develop](https://github.com/abuxton/operator/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/abuxton/operator/actions/workflows/ci.yml?query=branch%3Adevelop)
[![Newest version](https://img.shields.io/github/v/tag/abuxton/operator?sort=semver&label=version&color=00a82d)](https://github.com/abuxton/operator/releases)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-00a82d)](LICENSE)
[![For Macs with an Apple chip](https://img.shields.io/badge/macOS-Apple%20silicon-00a82d?logo=apple)](#install-it)

A Mac app that shows what your coding agents are doing, drawn as falling code. Each group of columns is one of your sessions. Point at it to read it, or click to open it.

![The home screen: sixteen sessions of eight agents, such as Claude, Codex, Copilot and Grok, as columns of falling characters, each agent in its own colour](docs/pictures/rain.png)

- **RAIN** shows who is working, and a white rabbit hops through a session that waits for your answer. It can fill every screen you have. [How to read the rain](docs/reading-the-rain.md) explains every mark.
- **SESSIONS** lists them all, with search, filters, your own tags and notes, and the command that carries each one on.
- **TOKENS** and **ACTIVITY** show what was used and when, by day, project and model.
- **SKILLS** lists the skills your agents load, for every project and in each one, and points out what is worth reading in them. Find new ones on skills.sh by saying what you need. Open a repository of skills, review all of it, and install the ones you want with `npx skills`, in one project or everywhere. Update and remove them there too. Claude's plugins as well: read everything that one can run before Claude Code installs it.
- **In the Mac's menu bar**, an icon shows when a session waits for you, also while the window is closed.
- **Accessible mode** lets the rain fall once, then keeps it still, and makes everything easier to read. [Accessibility](docs/accessibility.md) says what was checked.

The sessions in these pictures are invented.

| ![A list of sessions, with one open beside it](docs/pictures/sessions.png) | ![Tokens used, by day](docs/pictures/tokens.png) | ![Skills, by project, with how much in each is worth reading](docs/pictures/skills.png) |
|---|---|---|

## Which agents it can watch

- Claude Code, in a terminal, VS Code or the Claude desktop app
- Codex, in a terminal, an editor or its app
- GitHub Copilot CLI
- Grok, OpenCode and Pi, in a terminal
- Ollama: chats in a terminal, and what its server uses
- Apple's on-device model, through `fm chat`

Not every agent records everything. Ollama and Apple's model keep little about a chat, so Operator shows less of them, and some agents don't write down when they ask for your permission. [The full list](docs/supported-agents.md) says what is limited, what is planned and what can't be done. PLUGINS, in the app, says which ones are on your Mac. You can also [write a plugin](docs/plugins/guide.md) for another.

## Install it

You need a Mac with an Apple chip (M1 or later).

With [Homebrew](https://brew.sh):

```
brew tap abuxton/operator https://github.com/abuxton/operator
brew install --cask abuxton/operator/operator
```

Homebrew asks whether to trust this cask. Press `y`: that covers Operator only. If Operator is in Applications already, move it to the Bin first. [More about both](docs/installing.md#with-homebrew).

Then go on at step 3. Or by hand:

1. Download the `.dmg` file from [the latest release](https://github.com/abuxton/operator/releases/latest).
2. Open it, and drag Operator to Applications.
3. Open Operator. macOS stops it, because Operator isn't signed with a paid Apple account, so Apple can't say who made it. Close the warning.
4. If your file came from the address above, go to System Settings, Privacy & Security, and press **Open Anyway** next to Operator. That allows this one app, and the protection stays on for everything else.

Instead of steps 3 and 4, you can allow it in a terminal (optional). This skips macOS's check of Operator, so [read when not to use it](docs/installing.md#why-macos-stops-it-the-first-time) first:

```
xattr -dr com.apple.quarantine /Applications/Operator.app
```

[Installing](docs/installing.md) has more about the warning, and how to check that your file was built from this code. New versions install the same way, or with `brew upgrade --cask abuxton/operator/operator`.

## What it reads, keeps and sends

- **Reads:** the files your agents already write, such as those in `~/.claude` and `~/.codex`, and the list of running programs. It asks Ollama's server on your own Mac what is in use. It changes an agent's files only when you install, update or remove a skill or a plugin, and it shows first what will change. [Each agent's page](docs/supported-agents.md) lists exactly what it reads.
- **Keeps, on your Mac only:** your settings, and the tags, notes and names you give sessions. It also keeps the daily numbers of each session with its project folder, because agents delete old sessions. Those never include a title or a prompt. Ollama keeps no record of its terminal chats, so Operator remembers for 30 days that they were open.
- **Sends:** nothing about your sessions. Once a day it asks GitHub whether there is a newer version. You can switch that off under SETTINGS, About. When you search for a skill, the words you typed go to skills.sh. When you open or install skills, npm, the site that holds them and skills.sh are asked for them by name.

To remove Operator, move it to the Bin. Its settings, tags and notes stay until you delete [two folders](docs/installing.md#removing-it).

## Run it from the code

You need [Node.js](https://nodejs.org) 22 or later.

```
git clone https://github.com/abuxton/operator
cd operator
npm install
npm run dev
```

`main` has the released version. For the newest work, run `git switch develop` before `npm install`. The first start downloads Electron, about 100 MB.

`OPERATOR_DEMO=1 npm run dev` adds 24 invented sessions, to try it without your own. UPDATE, under SETTINGS, About, gets new commits and starts Operator again. To run it as it is released, use `npm run build` and then `npm start`.

## More

- [How to read the rain](docs/reading-the-rain.md): the columns, the marks, the white rabbit and the help panel
- [Keyboard](docs/keyboard.md): every key, and how the arrows go through a screen. Press `?` in the app for the same
- [Configuration](docs/configuration.md): the config file, and every setting
- [Contributing](CONTRIBUTING.md), and the [plans](docs/plans/README.md) and [design](docs/specs/2026-12-31-operator-design.md) behind it
- [How a release is made](docs/releasing.md)

Operator is a rebuild of [gridwatch](https://github.com/abuxton/gridwatch), with a look from the turn of the millennium and a plugin for each agent.

Operator makes its sounds itself, with no samples. Ideas for them came from sounds on Envato Elements: [Epic Matrix Impact](https://elements.envato.com/epic-matrix-impact-X79PHJ6) by HollywoodEdge, [Matrix Voltage Crackle](https://elements.envato.com/matrix-voltage-crackle-T4P7DNA) by lokohighman, [Matrix Distortion](https://elements.envato.com/matrix-distortion-2257DY4) by Intro-Boom, [Dizzy Matrix Machine](https://elements.envato.com/dizzy-matrix-machine-UV2GAA7) by FxProSound and [Glitch Electric Matrix](https://elements.envato.com/glitch-electric-matrix-8N4TFFQ) by Top-Up-Sounds.

## Licence

[MIT](LICENSE). Parts are ported from gridwatch: see [third-party notices](THIRD_PARTY_NOTICES.md).
