# Operator

A desktop monitor for coding-agent workload: Electron, React 18, TypeScript, Vite. The [design spec](docs/specs/2026-12-31-operator-design.md) holds the shared decisions, and [docs/plans](docs/plans/README.md) has one plan per ticket.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the app with live reload. `OPERATOR_DEVTOOLS=1` opens the developer tools. |
| `OPERATOR_DEMO=1 npm run dev` | The same with the demo plugin's 24 invented sessions. |
| `OPERATOR_EXTRA_SCREEN=1 npm run dev` | Pretends there is a second screen, so USE ALL SCREENS opens a wall as a small window. |
| `npm run package` | Builds the app and its installers for this system into `release/`. Add `-- --dir` for only the app, without an installer. |
| `npm run test:package` | Opens the packaged app and checks it: sessions, signature, licences, no demo. Package first. CI runs it on Linux, macOS and Windows. |
| `npm run docs:licences` | Writes the licences of everything that ships into `THIRD_PARTY_NOTICES.md`. `lint` fails while it is out of date, and the build fails if something is bundled without one. |
| `node scripts/icon.mjs` | Draws the app's icon into `build/`, from the map in that file. |
| `npm run lint` | ESLint, no warnings allowed, then `scripts/check-style.mjs`: no fixed colours outside `src/theme/`, and ASCII art within 80 by 16 |
| `npm run docs:config` | Writes `docs/configuration.md` from the settings in `core/config.ts`. `lint` fails while it is out of date. |
| `npm run docs:keys` | Writes `docs/keyboard.md` from the keys in `core/keys.ts`. `lint` fails while it is out of date. |
| `npm run docs:rain` | Writes `docs/reading-the-rain.md` and `docs/pictures/marks/` from the marks in `core/marks.ts`, their drawings, the help's words and the plugins' manifests. `lint` fails while they are out of date. |
| `npm run docs:agents` | Writes `docs/supported-agents.md` from the plugins' manifests and `plugins/support.json`. `lint` fails while it is out of date. |
| `npm run docs:plugins` | Writes the facts in each `plugins/<id>/README.md` and in the template's from its `operator.plugin.json`, and the tables in `docs/plugins/reference.md` from `core/contract/`. `lint` fails while one is out of date, or if any plugin lacks either file. |
| `npm run typecheck` | TypeScript |
| `npm test` | Unit tests |
| `npm run build` | Type check, then build into `dist/` and `dist-electron/` |
| `npm run test:e2e` | Opens the built app and drives it. Build first. On Linux without a screen, put `xvfb-run -a` in front. `e2e/app.ts` points every agent at an empty folder, so the tests never read your own sessions; do the same for each new agent. |

## Folders

```
core/            shared types, schemas and pure logic; no Electron, no React
  contract/      what a plugin must provide, and the test kit for plugins
electron/        main process and preload
plugin-host/     entry point of each plugin process
plugins/<id>/    bundled plugins: a folder with operator.plugin.json, README.md and index.ts
examples/        plugin-template/, a working plugin to copy; checked and tested, but not built into the app
src/             renderer: shell/ screens/ wall/ theme/ rain/ ascii/, and lab/ for development only
e2e/             tests that drive the real window
```

Imports go one way: everything may import `core`, `core` imports none of the others, and nothing imports from `plugins/`. ESLint enforces this.

## Rules for every job

- Before starting a ticket, review its plan against what is built now, as [docs/plans/README.md](docs/plans/README.md) describes, and post the summary.
- Branches follow gitflow. `develop` is where work lands and `main` holds releases. Branch from `develop` as `feature/<ticket>-<what-it-does>`, e.g. `feature/02-plugin-host`, or `bugfix/<what-it-fixes>`. `release/<version>` goes from `develop` to `main`. `hotfix/<what-it-fixes>` starts from `main` and goes back into both.
- One pull request into `develop` per piece of work, with the job number at the start of the title or commit, e.g. `2.3: restart crashed plugins`.
- Write the listed tests first and see them fail.
- Before opening the pull request, lint, type check, unit tests, build and window tests all pass.
- Library versions match gridwatch's `develop` `package.json` unless the plan says otherwise. New dependencies beyond spec section 3 need adam's agreement. Dependabot proposes minor and patch updates weekly; if `lint` then says the licences are out of date, run `npm run docs:licences` on its branch.
- Files ported from gridwatch start with `// Ported from gridwatch (MIT, © 2026 Faesel Saeed).` Take them from commit `f13fded`.
- No real transcripts, names or paths in fixtures. The repo is public.
- No agent names outside `plugins/`. `core/boundary.test.ts` enforces this once there are plugins.
- Colours come from `--op-*` variables only. `core/palette.ts` derives them all from the person's accent and background. Use `--op-accent-text` for accent-coloured text and `--op-accent` only as a fill, with `--op-on-accent` on top.
- Text sizes are `calc(13px * var(--op-text-scale))`, so they follow the person's text size. ASCII art, the rain and icons keep plain sizes.
- If the person has to change something outside Operator, such as an environment variable, a system setting or another program, the app says what, why and how to undo it, gives the exact command to copy and a way to check again (spec section 5.10). For a plugin, that goes in its manifest (ticket 23). Never change it silently, and never run `sudo`. Every setting has a control in the app.
- If a job can't be done as written, stop and ask. Don't widen the plugin contract or the scope to get past it.

## Adding a setting

1. Add one entry to `Config` and `CONFIG` in `core/config.ts`: its schema, its default and a sentence about it. The defaults file, the editor hints and the checks all follow. If its schema is of a new kind, teach `allowedBy` to say it in words.
2. Run `npm run docs:config`, and give it a control in `src/screens/Settings/`.

What the app remembers by itself goes in `State` in `core/settings.ts`, not here. A plugin's settings go in its manifest. `electron/config-store.ts` reads, watches and saves the person's `config.json`: every change, from the window or from the file, goes through its `onChange`. Window tests keep theirs in their own data folder; `OPERATOR_CONFIG_DIR` moves it for anything else.

## Versions and updates

`electron/updates.ts` asks GitHub for the latest release and `src/screens/Settings/About.tsx` shows the answer. Nothing is installed by itself. The version tag also shows the commit, from git in a clone and from the build in a packaged app, unless that commit has the version's own tag. UPDATE, for a clone, is checked by `electron/clone-update.ts` and done by `scripts/update-clone.mjs` once the app has closed; it only fast-forwards the current branch. `OPERATOR_RELEASE_URL` replaces GitHub's address while the app isn't packaged: point it at a file like `{"tag_name": "v9.0.0", "html_url": "https://github.com/abuxton/operator/releases/tag/v9.0.0"}` to see the notice.

## Workflows and releases

[docs/releasing.md](docs/releasing.md) says how a release is cut. `release.yml` runs `ci.yml` for a version tag and puts the Mac installer from that run in a draft; `scripts/release.mjs` has its checks. It never publishes. Name an action by its full commit, with the version as a comment, and install packages with `npm ci --ignore-scripts`; `scripts/workflows.test.mjs` fails otherwise. Don't rename the jobs `build` and `macOS`: branch protection asks for them by name.

## Adding a screen

1. Add it to `SCREENS` in `src/shell/screens.ts`, and start it with `<ScreenHeader>`.
2. Call `useStreamTargets(targets)` in it, with `sectionTargets({ elementId: 'Label' })` for a simple screen. The loading rain falls until this says the screen is ready, so without it the rain never ends. A screen that waits for data passes `{ ready: false }` until it has some.
3. Anything that moves uses `onFrame` from `src/rain/loop.ts`, and only while `useLook().moving` is true. That loop rests while the computer is locked (`electron/away.ts`), because the page still counts as visible then.
4. What someone needs to know about a list, and what they can do with it, goes above it and not under it, in the code too, so that the keyboard has the same order. Only what shows the rest of a list comes at its end, and MARK REVIEWED after what was read. `e2e/above-lists.spec.ts` checks some of it.

To judge the look, run `npm run dev` and open http://localhost:5173/?rain-lab in a browser. It has every rain mode and layout with its frame cost, and every ASCII piece.

## Accessibility

[docs/accessibility.md](docs/accessibility.md) says what was checked against WCAG 2.2 AA, and what wasn't. Keep it true: if a change alters an answer there, change the page too. Never write that Operator is compliant.

Accessible mode is the setting `accessible`, read with `useLook().accessible` or, in CSS, `:root[data-accessible='on']`. `shownIn` in `core/settings.ts` says which settings it overrules. It never changes them. The one thing that moves by itself is the fall of rain when RAIN opens: `src/rain/useOneFall.ts` ends it within the 5 seconds that WCAG allows. Something that the usual look can't meet gets its answer there.

- An agent's colour comes from `useAgentLooks`: `color` for shapes, and `textColor` for words, which can be read on every surface.
- What shows when something is pointed at also shows when it has the focus, goes with Escape (`:root[data-tips='off']`), and is somewhere without pointing in accessible mode.
- A target is at least 24 by 24 pixels, a chart has its figures in text, and colour is never the only sign.
- `src/shell/Announcer.tsx` tells screen readers about another screen and about waiting sessions. What closes gives the focus back to what opened it.

## Keys and help

`core/keys.ts` lists every key. The window, the help panel (`src/help/`) and `docs/keyboard.md` read that list, so none of them can say something else. To add one, put it there, teach `pressOf` its press if it is a new kind, answer it with `useKeys` from `src/shell/useKeys.ts`, and run `npm run docs:keys`. Don't add a `keydown` listener for a letter: `useKeys` is what keeps keys quiet while someone types, holds Cmd, Ctrl or Alt, confirms something, or has switched single keys off. No key deletes, clears or saves anything.

`src/shell/useArrows.ts` lets the arrows go through every screen but the rain, from control to control by where they stand (`core/arrows.ts`), so a new screen needs nothing for it. `data-pane` marks a part that up and down stay in, such as a list with a detail beside it, and `data-start` where the first press goes. A part that answers arrows itself, such as the calendar, calls `preventDefault` only when it has somewhere to go, and so does everything that answers Escape: otherwise Escape also lets go of the arrows.

A new screen also gets its words in `src/help/about.ts`. The panel isn't modal, so that keys can be tried while reading them: the rain makes room for it, and below 900 px it closes when the focus goes elsewhere.

What a screen can be told to do goes in the help too, not in a bar that is always there: put it into `controls` from `HelpContext`, as `src/screens/Rain/Controls.tsx` does.

## The Mac's menus and the menu bar icon

`electron/menu-template.ts` has the application's menus and `electron/tray-template.ts` the menu of the icon in the menu bar. Both are plain lists, so they can be tested without a window. An item that is for the window sends a `MenuCommand` (`core/menu.ts`), which `App.tsx` obeys; if the window was closed, it opens first and takes the command once it has loaded. The window says what it shows with `window.showing`, for the ticks. Names of screens and of the sections of SETTINGS are in `core/menu.ts`, so a new one gets into the menus too. A shortcut comes from `core/keys.ts`, with `menu: true` if only the menu answers it, and is never a letter alone.

The icon (`electron/tray.ts`) is only on macOS. `electron/tray-icon.ts` draws it from a map of pixels. It never moves, and its menu has no session names unless the setting `menuBarNames` is on. While no window shows, sessions are scanned every 30 seconds for it, and not at all when it is switched off.

## The home screen

`core/workload.ts` turns sessions into groups of streams, `core/rain-layout.ts` says where they go, `src/rain/live.ts` moves them and `src/rain/RainWall.tsx` puts buttons over them. It has three levels (`RAIN_VIEWS`), and `src/rain/RainView.tsx` shows the one it is at: full-page rain (`src/rain/FullRain.tsx`), where it opens and stays until a click, Enter or an arrow key; Downpour; and Monitors, after another click. Escape goes back up one at a time. The settle setting (`src/rain/useRainLayout.ts`) goes to Monitors from either of the others. Where nothing may move there is no full-page rain. Each window has its own layout. A wall is the same page opened with `?wall=<id>`; `electron/walls.ts` decides which screens have one and `core/rain-walls.ts` which sessions each gets. An event goes to every window, not only the main one.

Every session has five streams, each with a mark on top: its agent, where it runs, its state, what it's doing and how full its context is. `core/marks.ts` has their words and `src/rain/icons.ts` their drawings. What a plugin doesn't report shows as not known. The white rabbit (`src/rain/rabbit.ts`) hops only through a session with `turn: 'waiting'`, so a plugin reports that only for a question or a permission.

The rabbit also pays rare visits to a session that nobody waits on: `core/rabbit.ts` picks it, `electron/rabbit-visits.ts` decides when, for all windows together, and `src/eggs/Visit.tsx` draws it. A visit is never white and always says why it came, because white means blocked. `OPERATOR_RABBIT_SOON=1` brings it at once while the app isn't packaged. Keep it out of the help and the README.

## Sounds

`src/sound/recipes.ts` makes each sound from oscillators and noise: no files, no samples, nothing from a film. It imports nothing, because `e2e/sound.spec.ts` renders it by itself. `src/sound/player.ts` plays one at a time and suspends the audio afterwards, so that it costs nothing between sounds. A sound goes only with movement that someone sees and that opens something: not with a refresh, an agent's news, a wall, a hidden window, a locked computer or accessible mode. Play one with `play` from `SoundContext`, which does nothing outside the main window.

## TOKENS and ACTIVITY

`core/stats.ts` does every sum, over sessions on disk and remembered ones together; the screens only draw (`src/screens/useCounted.ts` brings them both). Tokens per day come from `daily`, so they fit any range. Cost and models are for whole sessions, and the screen says so. An agent's own total can be more than its days add up to. Its session files don't show when the rest was used, so those tokens have no day: they count only in a range that holds the whole session, and the screen says how many there are. Input and output are never added up, and a figure that not every session has says how many it covers.

`electron/history-store.ts` keeps each session's numbers in `history/<year>.json` in the app's data folder, because agents delete old sessions. `core/history.ts` lists what is kept: never a title, a prompt or a note.

## SKILLS

Each plugin lists its own agent's skills. `electron/skills.ts` asks them all, puts each skill in its places (GLOBAL, or the projects that sessions ran in and the folders the person added) and counts a shared folder once. `core/skill-review.ts` finds what is worth reading, by fixed rules: a fact says what a skill can do, never that it is bad. It must stay quick with a megabyte on one line. `electron/skill-store.ts` keeps `skills.json`: the hash of what the person reviewed, so a change shows as CHANGED SINCE REVIEW, and their added folders. Nothing in a skill is ever rendered: `Source.tsx` shows it as text, with hidden characters spelt out. The window imports only types from `core/skill-review.ts` and `core/skill-folders.ts`, because both use Node.

### Finding them

`core/skills-search.ts` takes the filler out of what was typed after "Operator, I need…" and checks the answer; `electron/skills/search.ts` asks skills.sh, only when the person presses Return or SEARCH: once with all the words and once with each useful one (`questionsFor`), because it finds less the more words it gets. Of up to three useful words, each is also asked as someone's name on GitHub, with the others as their skill's (`ownersFor`), and what fits comes first. The list doesn't know everyone, so a word that found nothing gets a button to open `<name>/skills` (`maybeOwner`). `mergeFound` makes one list of the answers, and of a word's own answer only the skills named after it count (`isNamed`). Those fixed words always show and are never sent. Nothing but the words goes out, and no search is kept. `src/screens/Skills/find/` draws it, and a result opens its collection in `install/`. `OPERATOR_SKILLS_SEARCH_URL` replaces the address while the app isn't packaged.

One phrase there gets a surprise instead of a search (`core/eggs.ts`, `src/eggs/`), unless the setting `surprises` is off. Keep it out of the help and the README. Its drawings are `src/ascii/art/kit-*.txt`, at most 24 by 8: our own, and nothing that is a real weapon or comes from a film. Of the film there is only a link to a search for the scene, which opens when it is pressed. With less motion nothing rushes: the kit is a still picture with the link.

### Installing them

`npx skills` does it, at the fixed version in `core/skills-cli.ts`, which also writes every command line: nothing else does. Before raising the version, repeat the checks in plan 15. `electron/skills/cli.ts` runs it with `--prefix` on a folder of Operator's own, because plain `npx` obeys what a project's `.npmrc` and `node_modules` say. Always pass `-p` or `-g`. An agent can be installed for if its manifest has `skillsId`. The demo has none, so that it never installs anything real.

1. `stage.ts` fetches a whole collection into a folder where no agent looks, and it is reviewed there. It gets `STAGE_LIMIT_MS`, and then says why it stopped.
2. `change.ts` installs, updates and removes, one at a time. It copies every folder and lock file that it can touch first, and puts back whatever isn't exactly what was reviewed. A skill that is already there is never replaced.
3. `service.ts` is what the window talks to. It takes names of agents, places and skills, never a path.

An agent's own packages, such as plugins, go another way: `electron/skills/packages.ts` asks the agent's plugin for the commands (`packageCommand`), shows them, and runs them with a program that the manifest names in `access.runs`. It stages a package first, apart from the person's settings, `core/package-review.ts` lists what can run, and what arrives is compared with what was read. Reviewing a package counts for the skills that it brought (`coverReviews`). One that runs a command to be installed, or brings others, is only shown. The screens are in `src/screens/Skills/packages/`. `plugins/claude/lib/packages.real.test.ts` tries it with the real Claude Code, where that is installed. The demo's packages are invented and stay in its data folder.

The screens for skills are in `src/screens/Skills/install/`. `Install.tsx` has the steps and asks for everything; the others draw one step each. `mustBeRead` in `core/installing.ts` says which skills need the person's tick. Window tests use `e2e/fake-npx/npx.mjs` in place of npx.

`real-tool.test.ts` tries all of it with the real tool in folders of its own. It needs npm's registry, and is left out without it, except on CI.

Programs on the person's computer are found with `electron/tools/find.ts` and run with `electron/tools/run.ts`: no shell, a time limit, and the whole group of processes stopped at the end.

## Adding a plugin

The [guide](docs/plugins/guide.md) goes through it step by step, and the [reference](docs/plugins/reference.md) has every field and method. In short:

1. Find out what the agent records, and what it doesn't. That decides what the plugin can show.
2. Copy `examples/plugin-template` to `plugins/<id>` and rename what is in it. The build finds it; there is no list.
3. Fill in `operator.plugin.json`, with `requires`, `limits` and `access` checked against the code and the tool's own documentation. Write `README.md` under its four headings. There are no exceptions, the demo included. Then run `npm run docs:plugins`.
4. Write the code and its tests, `describePlatformContract` among them, with invented fixtures.
5. Outside that folder, change only `e2e/app.ts` (an empty folder for the agent), `e2e/fake-npx/npx.mjs` (its skills folder, if it has a `skillsId`), `plugins/support.json` (remove its entry) and what `npm run docs:agents` writes. If that isn't enough, the contract is wrong: stop and ask.

Each field in `core/contract/` has a `.describe()`, which the reference is written from. `lint` fails for a field without one. If what a plugin has to do changes, change the guide and the template in the same pull request.

`detect` names its `problem` when it is one of those in `core/contract/runtime.ts`: each has its own words and next step in `src/screens/Plugins/Problem.tsx`. A `scan` that meets data it doesn't know throws `PlatformError('unreadable', why)`, and one that skips sessions says how many with `ctx.unreadable`. What a platform can't show goes in `limits` in its manifest, which labels it LIMITED.

An agent that keeps no record of its terminal chats can use `core/terminal-chats.ts`: it finds them among the running programs and remembers them for 30 days. The plugin says which command lines are chats. A command line can hold a prompt, so nothing but what `match` gives back is kept. `core/saved-json.ts` keeps a small file in a plugin's data folder.

An agent's skills come from `listSkills` and `readSkillFile`. `skillsFrom` in `core/skill-folders.ts` makes both from the folders that the plugin names, and never reads outside a skill's folder. An agent that has none says `noSkills` in its manifest; without either, Operator says that it doesn't know. `host.callAgent` asks for them.

`plugins/support.json` lists the agents that have no plugin. `cannot` needs a reason that someone has checked, and the date. `looksFor` is only asked whether it exists.

The host (`electron/plugins/host-manager.ts`) decides whether a plugin runs. The session store (`electron/session-store.ts`) scans, merges and marks sessions stale.

## A plugin's page

PLUGINS lists the agents, and each opens a page, `src/screens/Plugins/PluginPage.tsx`. It is the same for every plugin and comes from its two files, so a plugin needs no code for it. `sections.ts` names its parts and says which one helps with a problem. Operator never runs a command shown there.

A plugin's document is treated as written by a stranger. `electron/plugins/document.ts` reads only `README.md` in the package's own folder. `core/read-document.ts` turns it into a list of known parts, and `Document.tsx` draws those with our own elements: never use `dangerouslySetInnerHTML`, and never make a link of anything but https.

## The person's own tags, notes, pins and names

`electron/meta-store.ts` keeps them in `meta/<agent>/<id>.json`, and `core/session-meta.ts` has the limits. The window changes them only through `src/screens/Sessions/useMeta.ts`, which shows a change at once and never drops a typed note. Only one copy of Operator runs per data folder, so a second can't write over them: give it its own with `--user-data-dir`.

Tags by folder are rules in the setting `autoTags`. `core/auto-tags.ts` works them out each time sessions are merged, into `folderTags`; they are never saved in `meta/`. A tag that is also the person's own shows once, as their own. CLEAR in Settings goes through `clear` in the meta store, and then the window forgets its unsaved edits (`forgetEdits`).

ARCHIVE hides a session in Operator only: `archivedAt` in its `meta/` file, set by `setArchived` in `electron/session-store.ts`. `archived` on a session is worked out in `core/merge.ts`, and ends by itself when the session is used again, so nothing at work is ever hidden. The list, the rain and the walls leave archived sessions out; the sums, the history and the skills don't.

`electron/reveal.ts` decides what "show in folder" may show. The window sends a session and a file's position, never a path.

## Adding an IPC call

1. Add the method to `OperatorApi` in `core/api.ts`. The type checker then asks for its name in `CHANNELS`.
2. Answer it in `electron/main.ts`, or `electron/plugin-setup.ts` for sessions and plugins, with `handle(channel, schema, fn)`. The schema checks the arguments before `fn` runs.
