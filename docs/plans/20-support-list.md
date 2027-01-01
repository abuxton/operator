# 20: What Operator can and can't watch

**Needs:** 02, 04. **Spec:** section 4.10.

## Outcome

Anyone can see which agents Operator works with, which it can't, and why. Trying one that won't work always gets a plain answer and a next step, never a blank screen.

## Approach

The PLUGINS screen already shows what is installed, what state it is in and which packages were refused. This adds the agents that have no plugin, and turns "unavailable" into a few named problems, each with its own help.

Agent names may not appear outside `plugins/`, so the list lives there as data. The app and the docs both read the same file, so they can't disagree.

## Out of scope

Writing plugins for more agents. Looking for new entries online. Reading anything from an unsupported agent: Operator checks only whether its folder exists.

## Job 20.1: Contract additions

**Files:** `core/contract/{manifest,runtime,session,testkit}.ts` and tests, `electron/plugins/`, `plugins/claude/`, `docs/specs/2026-12-31-operator-design.md`

**Build**
- `detect()` may add `problem: 'not-installed' | 'no-data' | 'needs-setup' | 'unreadable'` next to `reason`. The host adds `wrong-os` in `platformState()`, where it already skips a platform made for another system. `problem` stays optional: the host gives two reasons of its own that fit none of these.
- `detect()` isn't asked again once a platform is ready, so later trouble comes from `scan` throwing. Let that error carry `problem` too: a plugin throws `PlatformError(problem, message)`. A platform that turns `unreadable` after working keeps its last sessions, marked STALE.
- A platform contribution may have `limits: string[]`: short sentences on what is missing, such as "Ollama doesn't record tokens." LIMITED is a label beside the state, passed through `PluginStatus`, not a state of its own: a limited platform can also be stale.
- `SessionRecord.kind` gains `chat`, for work with a model that isn't coding. Add one to the demo, whose test expects every kind.
- A `daily` entry has either `inputTokens` and `outputTokens`, or `totalTokens` with `estimated: true`, for agents that record only a rough total. It is a union of two shapes.
- `PluginContext` gains `unreadable(platformId: string, count: number)`, so a platform can say how many sessions its last scan had to skip. PLUGINS adds them to the count of records the host refused. The Claude CLI and Copilot platforms call it for corrupt transcripts, which until now only reach its log.
- All of these are optional or widen a choice, so the contract stays at version 1.

**Tests**
- Every existing manifest and record is still valid.
- A platform whose `scan` starts to report `unreadable` keeps its sessions, marked stale.
- `available: false` with no `problem` is accepted and shown with its reason, as now.
- One corrupt transcript among three shows "1 unreadable" in PLUGINS, and the count returns to 0 once it is gone.
- A `daily` entry with both forms, or neither, is refused.

**Done when:** tests pass.

## Job 20.2: The list

**Files:** `plugins/support.json`, `core/support.ts` and test, `scripts/support-table.mjs`, `docs/supported-agents.md`, `README.md`

**Build**
- `support.json` lists only what has no plugin: `{ id, name, status: 'planned' | 'not-yet' | 'cannot', why, instead?, checked?, looksFor?: string[] }`. `cannot` needs `checked`, the date. `looksFor` holds folders whose presence means the person has it.
- What has a plugin comes from its manifest: WORKS, or LIMITED with its `limits`.
- First entries are in spec section 4.10. Only write `cannot` with a reason someone has checked, and the date.
- `support-table.mjs` writes `docs/supported-agents.md`. `lint` fails if the page is out of date. The README links to it.

**Tests**
- An id with a plugin and an entry in `support.json` fails the test, so a finished plugin can't stay "planned".
- `cannot` without a `why` is refused.

**Done when:** the page is right for every plugin in the tree.

## Job 20.3: Show it, and help

**Needs:** 20.1, 20.2. **Files:** `src/screens/Plugins/{SupportList,Problem}.tsx` and tests, `electron/plugins/`, `src/screens/{Rain,Sessions}/`, `e2e/support.spec.ts`

**Build**
- PLUGINS gets a section, OTHER AGENTS, with a search box. Each row has a status word, a reason and what to do instead. Statuses are words, never only a colour.
- An agent from the list whose folder exists comes first, marked FOUND ON THIS COMPUTER: "Codex is on this computer. Operator can't watch it yet."
- A search with no match says: "Operator doesn't know this one", with a link to ask for it as a GitHub issue. The link carries only the name typed.
- Each problem has its own words and one next step:

| Problem | Says | Next step |
|---|---|---|
| `not-installed` | "Not found on this computer", and where it looked | CHECK AGAIN |
| `wrong-os` | "Works on macOS only" | none |
| `no-data` | "Installed, but nothing recorded yet" | "Start a session and it will appear here" |
| `needs-setup` | The plugin's reason | The plugin's settings |
| none: a folder Operator isn't allowed to read | The plugin's reason | none |
| `unreadable` | "This version stores its data in a way Operator can't read" | UPDATE CHECK, and a link to report it |

- With no sessions anywhere, RAIN and SESSIONS list each enabled plugin with its problem, name the unsupported agents found on the computer, and link to PLUGINS. They never show an empty area.
- One platform's problem never hides another's sessions.

**Tests**
- Each of the five problems, from a fake plugin, shows its words and its step.
- With every plugin unavailable, RAIN shows the reasons and not a blank.
- `looksFor` checks existence only: a folder that can't be read still counts as found, and nothing inside it is opened.
- `wrong-os` starts no process.
- Playwright: search for an unknown agent and get the "doesn't know" answer.

**Done when:** tests pass, and on a machine with no agents at all, every screen explains itself.

## Job 20.4: Steps outside Operator

Added on 2027-01-01. adam: when Operator needs the person's environment or system changed, it has to be open about it and give as much help as possible **[adam]**. Spec section 5.10 has the rules. The first parts of this ticket are finished; this job comes with 18.4 and 19.4, the first to need it.

**Files:** `core/contract/manifest.ts` and test, `core/plugins.ts`, `electron/plugins/`, `src/screens/OutsideStep.tsx` and test, `src/screens/Plugins/`, `src/screens/Settings/About.tsx`, spec section 4.3

**Build**
- A platform contribution may have `steps: { title, why, how, command?, undo, undoCommand? }[]`, at most 6. `how` and `undo` are sentences, and `undo` is required: if there is no known way back, it says that. It is optional, so the contract stays at version 1.
- `<OutsideStep>` shows what changes, why Operator needs it, the command with COPY, how to undo it, and CHECK AGAIN. PLUGINS shows a platform's steps under SETUP: open while the platform isn't available, closed otherwise.
- Operator never runs these commands. They are fixed text from the manifest, one line each, and nothing read from the computer goes into them. One that starts with `sudo` says that it asks for a password.
- CHECK AGAIN looks again and says what it found, as it does for `not-installed` today.
- UPDATE in About, the one place where Operator does change something outside its own folders, already says what it will do. Add how to go back: after an update, show the command that returns to the earlier commit.

**Tests**
- A step without `undo`, or with a command of more than one line, is refused.
- COPY copies exactly what is shown. No step starts a process.
- With a platform that isn't available, its steps are in sight without a click, and the keyboard reaches each button.

**Done when:** tests pass, and every step in the tree has been followed and undone once on a real Mac, or says that it can't be undone.
