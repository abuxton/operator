# Operator

A desktop app that shows what your coding agents are doing, drawn as falling code. Every stream is a link to something real: a session, a chart, a skill.

Operator is a rebuild of [gridwatch](https://github.com/abuxton/gridwatch) with two changes: a falling-code look from the turn of the millennium, and a plugin architecture in which each agent, and each platform an agent runs on, is a plugin.

**Status:** early. SESSIONS lists your Claude Code and GitHub Copilot sessions as they happen, and marks the ones from the Claude desktop app, with search, filters and a detail panel. The look, the start-up, the colours, the settings and the plugin system work too. More agents and the live rain of sessions come next.

- [Design spec](docs/specs/2026-12-31-operator-design.md): what it is and how it fits together
- [Which agents it can watch](docs/supported-agents.md), which it can't, and why
- [Configuration](docs/configuration.md): the config file, and every setting with its default
- [Keyboard](docs/keyboard.md): every key. Press `?` in the app for the same
- [Installing](docs/installing.md): the macOS warning, and how to remove it all
- [Contributing](CONTRIBUTING.md), and the [guide to writing a plugin](docs/plugins/guide.md) for an agent it can't watch yet
- [Plans](docs/plans/README.md): one plan per ticket, broken into jobs, in build order

## Run it

You need [Node.js](https://nodejs.org) 22 or later.

```
git clone https://github.com/abuxton/operator
cd operator
npm install
npm run dev
```

The first run downloads Electron, about 100 MB. Changes to the interface show at once, and changes to `electron/` restart the app. After pulling new commits, run `npm install` again before `npm run dev`.

The version is at the bottom of the sidebar, with the commit you are running. Once a day Operator asks GitHub whether there is a newer release, and says so there. UPDATE, under SETTINGS, About, gets the new commits on your branch and starts Operator again. It stops if you have changes that aren't committed. The check sends nothing about you or your sessions, and you can switch it off under SETTINGS, About.

It reads the agents' own files, in `~/.claude` for Claude Code and `~/.copilot` for GitHub Copilot, and on a Mac what the Claude desktop app notes about its sessions in `~/Library/Application Support/Claude`. It never changes them. If your Claude Code or Copilot files are elsewhere, set the folder on that agent's page under PLUGINS.

To try it with invented sessions as well, start it with the demo plugin: `OPERATOR_DEMO=1 npm run dev`.

To run it as it will be released, use `npm run build` and then `npm start`. [CLAUDE.md](CLAUDE.md) has the rest of the commands and the project's rules.

## Licence

[MIT](LICENSE). Parts are ported from gridwatch: see [third-party notices](THIRD_PARTY_NOTICES.md).
