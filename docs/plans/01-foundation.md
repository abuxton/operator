# 01: App foundation

**Needs:** nothing. **Spec:** sections 3, 4.1, 4.8, 5.1.

## Outcome

`npm run dev` opens an Operator window with a working sidebar and empty screens, and CI checks every pull request.

## Approach

Scaffold from gridwatch's build setup, because it is known to work with this version of Electron, but start `main.ts` small and keep it small. Every IPC channel is declared once in a typed map that both the preload bridge and the main process use. The import rules from spec section 4.1 are lint errors from the first commit, since they're hard to add later.

## Out of scope

Rain, ASCII and palettes (03). Plugins (02). Installers (10).

## Task 1.0: Prepare the repository (person)

- Make sure `main` exists and holds these documents.
- Protect `main` and `develop`: require a pull request and the `build` check, once job 1.1 has created that check.

## Job 1.1: Scaffold, checks and CI

**Files:** `package.json`, `vite.config.ts`, `vitest.config.ts`, `tsconfig.json`, `eslint.config.js`, `index.html`, `electron/main.ts`, `electron/preload.ts`, `src/main.tsx`, `src/shell/App.tsx`, `core/boundary.ts`, `core/boundary.test.ts`, `.github/workflows/ci.yml`, `audit-ci.jsonc`, `LICENSE`, `THIRD_PARTY_NOTICES.md`, `CLAUDE.md`, `.gitignore`

**Build**
- Port the build, lint, audit and CI configuration from gridwatch. Package name `operator`, product name `Operator`, version `0.1.0`. Leave out `patch-electron-name`, which resets the macOS Launch Services database on every install. electron-builder comes in 02.
- Scripts: `dev`, `build`, `typecheck` (`tsc --noEmit`), `lint`, `test`, `test:e2e`.
- ESLint `no-restricted-imports` for each direction in spec section 4.1, and `react-hooks` rules as gridwatch sets them.
- `core/boundary.ts`: `findAgentNames(files: { path: string; text: string }[], agentIds: string[]): { path: string; line: number; name: string }[]`. The test runs it over the real tree with ids from `plugins/*/operator.plugin.json`, leaving out `demo`.
- CI: Node 22, `npm ci`, audit, lint, typecheck, build, unit tests, on every pull request, and on pushes to `main` and `develop`. One job named `build`.
- `CLAUDE.md`: the "Rules for every job" from `docs/plans/README.md`, the folder map and the scripts.

**Tests**
- `findAgentNames([{ path: 'a.ts', text: "x\nif (a === 'claude')" }], ['claude'])` returns `[{ path: 'a.ts', line: 2, name: 'claude' }]`.
- It matches `CLAUDE` and `isClaude`, but `['pi']` does not match `pipe`. Words split on case changes, digits and punctuation.
- With no manifests in the tree, the tree test passes.

**Done when:** CI is green on the pull request, and `npm run dev` opens a window that says OPERATOR.

## Job 1.2: Secure window and typed bridge

**Needs:** 1.1. **Files:** `electron/window.ts`, `electron/security.ts` and test, `electron/ipc.ts`, `core/api.ts`, `electron/preload.ts`, `src/global.d.ts`, `e2e/smoke.spec.ts`, `playwright.config.ts`

**Build**
- `core/api.ts` declares `interface OperatorApi`, exposed as `window.operator`, and a channel map. `electron/ipc.ts` exports `handle(channel, schema, fn)`, which parses arguments with a zod schema and rejects anything invalid before `fn` runs.
- First channels: `app.platform`, `app.version`, `app.openExternal`, `window.minimize`, `window.maximize`, `window.close`.
- `security.ts`: the CSP string for development and production, `isAllowedNavigation(url: string, appUrl: string): boolean`, `isAllowedExternal(url: string): boolean`. `appUrl` is the dev server or the built page. The built app may go only to its own page, not to any `file:` URL. Port the rest of the behaviour from gridwatch's `createWindow`. Production `connect-src` is `'self'`: update checks run in the main process.
- Window: frameless, 1200×750, minimum 480×400, sandboxed, context-isolated.

**Tests**
- `isAllowedExternal`: true for `https://github.com`, false for `http://a.b`, `file:///etc/passwd`, `javascript:alert(1)` and `not a url`.
- `isAllowedNavigation('https://evil.test', appUrl)` is false. With dev server `http://localhost:5173`, only that host is allowed. With a built page, another `file:` URL is refused.
- `handle` rejects a bad argument without calling `fn`.
- Playwright: the built app opens one window titled Operator, and `window.require` is undefined in the page.

**Done when:** the smoke test passes in CI on Linux under `xvfb-run`.

## Job 1.3: Sidebar shell and settings

**Needs:** 1.2. **Files:** `src/shell/{App,Sidebar,TitleBar,ScreenBoundary}.tsx` with CSS modules, `src/shell/screens.ts`, `src/screens/Settings/`, `core/settings.ts` and test, `electron/settings-store.ts` and test, `electron/atomic-json.ts` and test

**Build**
- `screens.ts` exports `SCREENS: { id: ScreenId; label: string; group: 'main' | 'bottom'; component: LazyExoticComponent }[]`, with the ids `rain`, `sessions`, `tokens`, `activity`, `plugins`, `settings`. Unbuilt screens show their label.
- The sidebar follows the widths in spec section 5.2: full, icons only, then a row of icons. Icons keep their accessible name and show a tooltip.
- Sidebar items are real `<button>` elements with `aria-current="page"`. Cmd/Ctrl+1 to 6 select screens in order.
- Settings live in `<userData>/settings.json` (ticket 22 moves them to `config.json`), not `localStorage`, so the main process can read them. `core/settings.ts` has the zod schema and `parseSettings(raw: unknown): Settings`. An invalid field falls back to its own default and the rest are kept.
- First settings: UI scale (0.8 to 1.35, default 1, in steps of 0.05, applied as Electron's zoom factor) and density (`compact`, `default`, `comfortable`).
- `atomicWriteJson(file, data)`: write a temporary file, then rename.
- `ScreenBoundary` catches render errors for one screen. The sidebar keeps working.

**Tests**
- `parseSettings({ scale: 99, density: 'compact' })` gives `scale: 1, density: 'compact'`.
- `parseSettings('{bad')` gives all defaults.
- Two overlapping `atomicWriteJson` calls leave valid JSON from one of them and no temporary files.
- Playwright at 480, 700 and 1200 px wide: every screen can be reached and nothing scrolls sideways.
- Playwright: change density, restart the app, and it is still set. Make a screen throw: the sidebar still changes screen.

**Done when:** all six screens open from the sidebar and by keyboard.

## Watch for

- Gridwatch's README says React 19, but its `package.json` has React 18. Use 18.
- A settings file edited by hand with a trailing comma must not stop the app starting.
