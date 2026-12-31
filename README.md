# Operator

A desktop app that shows what your coding agents are doing, drawn as falling code. Every stream is a link to something real: a session, a chart, a skill.

Operator is a rebuild of [gridwatch](https://github.com/abuxton/gridwatch) with two changes: a turn-of-the-millennium Matrix look, and a plugin architecture in which each agent, and each platform an agent runs on, is a plugin.

**Status:** early. The look, the start-up, the colours and the settings work. No agents are connected yet, so the other screens have nothing to show.

- [Design spec](docs/specs/2026-12-31-operator-design.md): what it is and how it fits together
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

To run it as it will be released, use `npm run build` and then `npm start`. [CLAUDE.md](CLAUDE.md) has the rest of the commands and the project's rules.

## Licence

[MIT](LICENSE). Parts are ported from gridwatch: see [third-party notices](THIRD_PARTY_NOTICES.md).
