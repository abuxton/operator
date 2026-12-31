# Operator

A desktop monitor for coding-agent workload: Electron, React 18, TypeScript, Vite. The [design spec](docs/specs/2026-12-31-operator-design.md) holds the shared decisions, and [docs/plans](docs/plans/README.md) has one plan per ticket.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the app with live reload. `OPERATOR_DEVTOOLS=1` opens the developer tools. |
| `npm run lint` | ESLint, no warnings allowed |
| `npm run typecheck` | TypeScript |
| `npm test` | Unit tests |
| `npm run build` | Type check, then build into `dist/` and `dist-electron/` |
| `npm run test:e2e` | Opens the built app and drives it. Build first. On Linux without a screen, put `xvfb-run -a` in front. |

## Folders

```
core/            shared types, schemas and pure logic; no Electron, no React
electron/        main process and preload
plugin-host/     entry point of each plugin process (not built yet)
plugins/<id>/    bundled plugins (not built yet)
src/             renderer: shell/ screens/ theme/
e2e/             tests that drive the real window
```

Imports go one way: everything may import `core`, `core` imports none of the others, and nothing imports from `plugins/`. ESLint enforces this.

## Rules for every job

- Branches follow gitflow. `develop` is where work lands and `main` holds releases. Branch from `develop` as `feature/<ticket>-<what-it-does>`, e.g. `feature/02-plugin-host`, or `bugfix/<what-it-fixes>`. `release/<version>` goes from `develop` to `main`. `hotfix/<what-it-fixes>` starts from `main` and goes back into both.
- One pull request into `develop` per piece of work, with the job number at the start of the title or commit, e.g. `2.3: restart crashed plugins`.
- Write the listed tests first and see them fail.
- Before opening the pull request, lint, type check, unit tests, build and window tests all pass.
- Library versions match gridwatch's `develop` `package.json` unless the plan says otherwise. New dependencies beyond spec section 3 need adam's agreement.
- Files ported from gridwatch start with `// Ported from gridwatch (MIT, © 2026 Faesel Saeed).` Take them from commit `f13fded`.
- No real transcripts, names or paths in fixtures. The repo is public.
- No agent names outside `plugins/`. `core/boundary.test.ts` enforces this once there are plugins.
- Colours come from the `--op-*` variables in `src/theme/tokens.css` only.
- If a job can't be done as written, stop and ask. Don't widen the plugin contract or the scope to get past it.

## Adding an IPC call

1. Add the method to `OperatorApi` in `core/api.ts`. The type checker then asks for its name in `CHANNELS`.
2. Answer it in `electron/main.ts` with `handle(channel, schema, fn)`. The schema checks the arguments before `fn` runs.
