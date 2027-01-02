# Operator design spec

Status: draft for adam's review, 2026-12-31. Reference: the `develop` branch of `abuxton/gridwatch` at `f13fded` (v0.42.0).

Statements marked **[adam]** were asked for. Statements marked **[call]** are design choices made while writing this, open to change at review.

## 1. Intent

Operator is a fun desktop app for monitoring agent workload **[adam]**. It shows which coding agents are running, what they are working on, and what they cost, across every agent and platform a person uses.

It keeps what worked in gridwatch and changes two things **[adam]**:

1. **Theme.** adam asked for a Matrix theme that leans hard into the 2000-era aesthetic. Operator does that with its own designs: falling code on an old terminal, with art from telephone switchboards. Each screen loads as tumbling characters, and there are ASCII renders throughout.
2. **Plugins.** Each agent is a plugin. Each platform an agent runs on (CLI, desktop, cloud) can be a plugin.

### Why plugins

gridwatch's `develop` branch is 6,589 added lines across 76 files ahead of `main` in `src/` and `electron/`, much of it to support Claude. `electron/main.ts` is 3,693 lines and holds all IPC and most Copilot logic. The session type hard-codes `source: 'copilot' | 'claude'`, and the source filter, the settings, the preload bridge and most pages know both names. A third agent would touch all of it again.

**The test of success:** adding an agent means adding one folder under `plugins/`. No file in the core, the main process or the UI changes, and none of them contains an agent's name. An automated test enforces this (section 4.7).

### Goals

- See all agent work, across agents and platforms, in one live view.
- Add an agent or platform without touching the core.
- See which skills are installed, globally and per project, and review and install them **[adam]**.
- One broken plugin never takes down the app or hides other plugins' data.
- A look people want to leave open on a second monitor, in a colour they like **[adam]**.

### What comes over from gridwatch

adam: "We also don't need everything gridwatch does." This split is a proposal **[call]**. The rule used: v1 keeps what shows or tidies agent work, and leaves out what configures agents. Skills are the exception: adam asked for them straight after v1.

| Keep in v1 | Later | Drop |
|---|---|---|
| | **First after v1:** skills, global and per project: see, review, install, remove **[adam]** | |
| Sessions list, detail, search and filters | MCP servers and agent definitions, as one read-only screen | Light-cycle race |
| Live status, tokens, context use, compactions, cost | Insights (AI feedback on prompts) | Editing skill files, exporting skills |
| Subagents and files changed | Transfer between sessions | Skills graph and orchestrator builder |
| Activity heatmap | | LSP servers |
| Tags, notes, pins, rename, auto-tag rules by folder **[adam]** | Recorded desktop messages and the `gridwatch-claude` command | Switching MCP servers and skills on or off |
| Show in folder | Archive and delete sessions **[adam]**. Importing gridwatch's tags and notes | Starting MCP servers to list their tools |
| UI scale, density, update check | | Trusted-folder management, rewind snapshots |

### Non-goals

- Starting, stopping or steering agents. Operator observes. The first version never changes an agent's files. Later, the only changes are archiving and deleting sessions, and installing, updating and removing skills and Claude's plugins through their own tools.
- Sync between machines, accounts, or an Operator server.

### Anti-goals

- The theme gets in the way: data waits for an animation, or text is hard to read.
- Plugins become the only way to do simple things, or the contract grows options nobody uses.

## 2. Approaches considered

**Where plugin code runs**

| Approach | For | Against |
|---|---|---|
| In the main process | Simplest | A bad parse freezes or kills the app. gridwatch v0.39.5 fixed exactly this: a session scan exhausted the main process's memory. |
| **One utility process per plugin package (chosen) [call]** | A crash or hang affects one package, and the contract is forced to be plain data | A message layer to write; roughly one extra Node process per agent |
| One shared process for all plugins | Fewer processes | One plugin's crash stops them all, and the culprit is hard to name |

**How to start**

| Approach | For | Against |
|---|---|---|
| Fork gridwatch and refactor | Working app from day one | Every file is shaped around two known sources, so it means refactoring all of it with the theme changing too |
| **New app, port the tested parts (chosen)** | The boundary is clean from the first commit | Features arrive in order rather than all at once |

The parts worth porting are the ones with no Electron imports and with tests: `claude-sessions.ts`, `claude-desktop.ts`, `claude-session-files.ts`, `claude-settings.ts`, `reveal-policy.ts` and their fixtures.

## 3. Stack

The same libraries as gridwatch **[adam]**, at the versions in its `develop` `package.json`: Electron 45, TypeScript 5, React 18, Vite 6 with `vite-plugin-electron`, Vitest 5, CSS Modules, Recharts, js-yaml, electron-builder, ESLint 10, JetBrains Mono, Node 22 in CI.

Three additions **[call]**:

- `zod`, because data from plugins has to be checked at runtime, and the TypeScript types can be derived from the same schemas.
- `@playwright/test` (development only), to smoke-test the real Electron window.
- Two sets of rain characters, chosen in Settings **[adam]**. **Katakana**, the default, is ordinary half-width katakana (U+FF66 to U+FF9F) and digits from DotGothic16, an OFL-licensed font bundled locally. **Switchboard** is our own drawn set: jacks, cords and switches, with digits and code punctuation. No lettering is taken from the film.

### Licence

gridwatch is MIT, © 2026 Faesel Saeed. Ported code must keep that notice, so the repo carries `THIRD_PARTY_NOTICES.md` with the full MIT text, and each ported file starts with `// Ported from gridwatch (MIT, © 2026 Faesel Saeed).` Operator itself is assumed to be MIT **[call]**.

All artwork and copy is original. The repo contains no film stills, logos, quotes, sound or fonts from the film, and doesn't redraw its code, props, characters or scenes.

## 4. Architecture

```
renderer (sandboxed)          main process                 utility processes
┌────────────────────┐   IPC  ┌──────────────────────┐ RPC ┌───────────────────┐
│ shell, screens     │◄──────►│ session store        │◄───►│ package: claude   │
│ rain, ascii, theme │        │ metadata, settings   │     │  claude (agent)   │
│ knows no agent     │        │ plugin host manager  │     │  claude/cli       │
└────────────────────┘        │ knows no agent       │     │  claude/desktop   │
                              └──────────────────────┘     ├───────────────────┤
                                                       ◄──►│ package: copilot  │
                                                           └───────────────────┘
```

### 4.1 Folders

```
core/            shared types, schemas and pure logic; no Electron, no React
  contract/      the plugin contract
electron/        main process and preload
plugin-host/     entry point of each utility process
plugins/<id>/    bundled plugin packages: claude, copilot, demo
src/             renderer: shell/ screens/ rain/ ascii/ theme/
```

Imports go one way: `src`, `electron`, `plugin-host` and `plugins` may import `core`. `core` imports none of them. Nothing imports from `plugins/`; packages are found by scanning for manifests.

### 4.2 Words

- **Package:** a folder with an `operator.plugin.json` manifest, a `README.md` (4.11) and one entry file. It runs in one process.
- **Agent plugin:** says who the agent is (name, sigil, colour, glyphs) and, if the agent has skills, finds and places them.
- **Platform plugin:** finds one agent's sessions on one surface. It names its agent.
- A package contributes one or more plugins. Each can be switched on or off by itself. A platform may belong to an agent from another package, so someone can add `claude/cloud` without touching the Claude package.

### 4.3 Manifest

```ts
interface PluginManifest {
  id: string                      // package id, /^[a-z][a-z0-9-]{1,30}$/
  name: string
  version: string                 // semver
  contract: 1
  main?: string                   // relative path inside the package; not needed if it only names an agent
  contributes: (AgentContribution | PlatformContribution)[]   // at least one
  access: { reads: string[]; writes: string[]; network: string[]; env?: { name: string; use: string }[] }  // shown to the person
}
interface AgentContribution {
  kind: 'agent'
  id: string                      // same pattern as package id, e.g. 'claude'
  name: string
  sigil: string                   // one printable character, unique among enabled agents
  glyphs?: string                 // 4 to 16 characters this agent's streams favour
  requires?: Requirement[]        // for all its platforms
}
interface PlatformContribution {
  kind: 'platform'
  id: string                      // '<agent id>/<slug>', e.g. 'claude/cli'
  agent: string
  surface: 'cli' | 'desktop' | 'cloud' | 'ide' | 'other'
  name: string
  os?: ('darwin' | 'win32' | 'linux')[]   // absent means all
  settings?: SettingField[]
  requires?: Requirement[]        // for this platform (4.11)
}
interface SettingField {
  key: string
  label: string
  help?: string
  type: 'text' | 'folder' | 'toggle'
  default?: string | boolean
}
interface Requirement {
  kind: 'install' | 'environment' | 'system'
  title: string
  why: string
  how: string
  command?: string                // one line, only ever copied
  link?: string                   // https only
  undo: string                    // says so if there is no way back
  undoCommand?: string
  optional?: true
}
```

Beside it, each plugin has a `README.md` with fixed headings (`core/plugin-doc.ts`). The facts in it are written from the manifest. Every plugin in this repository has both files, and `requires` on each platform, even if it is empty: `lint` fails otherwise. The host accepts a manifest without the new fields.

`access` is a declaration, not a sandbox. Utility processes have the person's full file and network access. The UI says so for external packages.

### 4.4 Runtime

The entry file's default export is a `PluginModule`. All arguments and results are plain JSON data.

```ts
interface PluginModule { activate(ctx: PluginContext): Promise<PluginRuntime> }
interface PluginContext {
  dataDir: string                 // private, writable, one per package
  settings(platformId: string): Record<string, string | boolean>
  log(level: 'info' | 'warn' | 'error', message: string): void
  unreadable(platformId: string, count: number): void  // sessions the latest scan had to skip
}
interface PluginRuntime {
  agents?: Record<string, AgentRuntime>
  platforms: Record<string, PlatformRuntime>
  dispose?(): Promise<void>
}
interface PlatformRuntime {
  // problem: 'not-installed' | 'no-data' | 'needs-setup' | 'unreadable'
  // available with a reason: it works, but what it reads is off right now
  detect(): Promise<{ available: boolean; reason?: string; problem?: PlatformProblem }>
  scan?(): Promise<SessionRecord[]>
  annotate?(nativeIds: string[]): Promise<Record<string, SessionAnnotation>>
  detail?(nativeId: string): Promise<SessionDetail | null>
  revealRoots?(nativeId: string): Promise<string[]>
  archive?(nativeId: string): Promise<ActionResult>
  remove?(nativeId: string): Promise<ActionResult>
}
interface AgentRuntime {
  listSkills?(projectDirs: string[]): Promise<SkillDef[]>
  readSkillFile?(refId: string, name: string): Promise<string | null>
  // an agent's own plugin system (ticket 15). The plugin says what to run; the core shows it and runs it
  packageCommand?(action: 'stage' | 'install' | 'update' | 'remove', request: PackageRequest): Promise<PackageStep[]>
  readPackage?(dir: string): Promise<PackageContents | null>
  listPackages?(projectDirs: string[]): Promise<InstalledPackage[]>
}
type ActionResult = { ok: true } | { ok: false; error: string }
```

**Capabilities are the methods present.** The host reports which optional methods exist and the UI shows a control only when its method does. There is no separate list to keep in step, and no `if (agent === …)`.

**OFFLINE.** A platform that is available and still gives a `reason`, such as a server that isn't running while its earlier days show, is OFFLINE in PLUGINS, with that reason. It keeps its sessions. The host asks `detect` again after each scan, so this changes by itself.

`settings()` returns the values at start-up. Saving a platform's settings restarts its package.

A platform must have `scan` or `annotate`. `scan` is for a platform that owns sessions. `annotate` is for one that knows more about sessions another platform found: Claude desktop starts sessions whose transcripts live in the CLI's folder.

The later features fit as optional additions without breaking version 1: `listMcpServers` and `listAgentDefs` on the agent, `transferContext` and `receiveTransfer` on the platform.

### 4.5 Sessions

```ts
interface SessionRecord {
  nativeId: string                // /^[A-Za-z0-9._-]{1,200}$/, and not '.' or '..'
  title?: string
  cwd?: string
  repository?: string
  branch?: string
  createdAt: string               // ISO 8601
  updatedAt: string
  status: 'running' | 'idle' | 'ended' | 'unknown'
  kind: 'coding' | 'research' | 'review' | 'chat'  // chat: work with a model that isn't coding
  lastPrompt?: string
  promptCount: number
  toolsUsed: string[]
  agentTypes: string[]
  models: string[]
  agentVersion?: string
  context?: { peak: number; initial?: number; window?: number; estimated: boolean }
  contextMissing?: 'pruned' | 'not-recorded'
  usage?: SessionUsage            // gridwatch's SessionCost shape; cumulative for the session
  // Local days, 'YYYY-MM-DD'. The second form is for agents that record only a rough total.
  daily?: ({ date: string; inputTokens: number; outputTokens: number } | { date: string; totalTokens: number; estimated: true })[]
  threads?: ThreadRecord[]        // what is going on inside it (section 5.2)
  badges?: string[]               // short, upper case, at most 12 characters each
  continueCommand?: string        // one line to type in a terminal to carry on with it
}
interface ThreadRecord {
  id: string                      // unique within the session
  kind: 'tools' | 'files' | 'subagent' | 'skill'
  label: string
  running: boolean
  count?: number                  // tool calls, files changed, uses
  lastAt?: string
}
interface SessionAnnotation { title?: string; badges?: string[] }
```

`SessionDetail` keeps gridwatch's shape (`src/types/session.ts`), without `rewindSnapshots` and `researchReports`.

The core turns records into sessions:

- **Key:** `<agent id>:<native id>`.
- **Merge:** when two platforms of one agent report the same native id, the record with the later `updatedAt` is the base (ties: the platform id that sorts first). Fields it lacks are filled from the other. `badges` and `platforms` are unions.
- **Annotations** fill a missing title, add badges and add the platform. They never overwrite.
- **Title shown:** the person's rename, then the record's title, then the annotation's title, then the first line of `lastPrompt`, then `UNTITLED`.

Agents delete old sessions: Claude Code does after 30 days by default. So Operator keeps each session's daily numbers, without titles or prompts, in its own data folder **[call]** (job 9.5).

The core owns tags, notes, pins and renames for every agent, in `<userData>/meta/<agent>/<nativeId>.json`. Agents' own files are never edited to store them. This removes gridwatch's two metadata paths.

**Tags** show the agent and where a session ran **[adam]**. The UI adds the agent's name. The plugin says where, as badges: CLI, DESKTOP, VS CODE, SDK or CLOUD. It names only what it knows.

**Continuing a session** **[adam]**: `continueCommand` is shown whole, to copy. Operator never runs it. The plugin quotes any folder name in it, and gives no command when the name can't be pasted safely.

For the marks (section 5.2), a record gains optional fields for where the session runs, whether it waits for the person, and what it is doing. Job 5.8 settles their form. Like everything here, they are left out when the plugin doesn't know.

`status` is `running` only when there is evidence, such as a live process id. A platform that can't tell says `unknown`; the UI doesn't guess.

### 4.6 Host manager

- One utility process per package that has a `main` file and at least one enabled plugin. It starts after `app.whenReady()`.
- Messages: `{ id, method, args }` one way and `{ id, ok: true, value } | { id, ok: false, error }` back. Every value from a plugin is parsed with its schema. One invalid session is dropped and logged; the rest are kept.
- Time limits: 60 s for `scan` and `annotate`, 10 s for the rest. A timeout stops and restarts the process.
- On a crash it restarts after 1 s, 5 s, then 30 s. A fourth crash within 10 minutes sets `failed`, with a RETRY button. Ten minutes without a crash resets the count.
- While a plugin is down, its last good sessions stay on screen, marked stale.
- Plugin status: `disabled`, `starting`, `ready`, `unavailable` (nothing on this machine, with the reason), `stale`, `failed`.
- Scans run every 10 s while the window is visible and stop while it is hidden. A new scan never starts while one is running. Plugins cache by file size and modified time, as gridwatch does.

### 4.7 Boundary test

`core/boundary.test.ts` reads every manifest in `plugins/` except `demo`, collects the agent ids, and fails if any appears as a word (ignoring case, and splitting names like `isClaude`) in a `.ts`, `.tsx` or `.css` file under `src/`, `core/`, `electron/` or `plugin-host/`. ESLint `no-restricted-imports` enforces the import direction in 4.1.

### 4.8 Security

Carried over from gridwatch: sandboxed renderer, context isolation, strict production CSP, navigation guards, `openExternal` limited to `https:`, atomic writes, size caps on input.

New: the renderer refers to things only by session key or `refId`. It never sends a path. "Show in folder" takes a session key and an index into that session's file list, and the main process checks the result against `revealRoots` with gridwatch's `isRevealAllowed`.

Chromium's spell checker is off, because it downloads dictionaries. Every window shares that session, the walls included.

Operator makes no network requests except the update check, a search for skills and whatever a plugin declares in `access.network`.

When the person searches for a skill, the words they typed go to skills.sh.

It starts other programs that use the network, only when the person asks: `npx` to fetch the `skills` tool and a skill, and `claude` to fetch a plugin. The tool's own usage tracking is off. Its security check sends the names of a public repository and its skills to skills.sh, and the app says so before the first use.

Today each plugin process inherits the app's whole environment, so it could read any key in it. Before secrets or outside plugins arrive, a plugin gets a short fixed list, plus the variables its manifest names (ticket 11 or 12, whichever is built first).

### 4.9 Skills

This is the first work after v1 **[adam]**. A SKILLS screen shows what is installed, and lets the person review and install skills. Skills are folders with a `SKILL.md`. They can tell an agent to run commands, so review is part of installing, not an extra.

```ts
interface SkillDef {
  refId: string                   // opaque, never a path
  folderId: string                // hash of the real folder, so two agents can share one entry
  folder: string                  // the path, to show to the person
  name: string
  description: string
  scope: 'user' | 'synced' | 'project' | 'plugin' | 'managed'
  projectDir?: string             // for scope 'project'
  pluginName?: string             // for scope 'plugin'
  // SKILL.md first. unread: why its text isn't shown, which is binary, a link that leads outside, no access, or git's history
  files: { name: string; size: number; unread?: SkillUnread }[]
  estimatedTokens: number
  modifiedAt: string
  hash: string                    // SHA-256 of all file names and contents
  removable: boolean              // true only for 'user' and 'project'
}
```

**Seeing them.** The plugin names its agent's folders, and the core reads them, the same way for every agent. Skills are shown by place, and by agent inside it, because an agent runs either in a project on disk or globally **[adam]**. GLOBAL has those available everywhere: the person's own, synced, managed by an organisation, and from plugins. Each project has its local ones. Projects are the folders Operator has seen sessions in, plus any the person adds. One folder can serve two agents: Copilot reads a project's `.claude/skills` as well as its own. Entries with the same `folderId` stand under each agent that reads them, and count once. Some clients read more or other folders than their agent's terminal, and the screen says so. An agent without skills says that it has none. One whose folders aren't known says that instead.

**Reviewing them.** Every file is shown as plain source, never rendered, so nothing hides in formatting. Above it is a list of facts found by fixed rules, in `core/skill-review.ts`:

- runs commands when it loads (Claude's `` !`command` `` and ` ```! ` blocks), with each command shown
- pre-approves tools (`allowed-tools`), or adds `hooks`
- contains scripts or binary files
- has files that Operator couldn't show: too large, no access, or git's history
- mentions web addresses, listed
- contains HTML comments or invisible characters
- links outside its own folder
- has the same name as an installed skill

It never says a skill is safe. With nothing found it says "Nothing flagged. Read it before you trust it." The person can mark a skill REVIEWED. That stores its hash, and if the files change it shows CHANGED SINCE REVIEW.

**Finding them.** The search line always starts with "Operator, I need…", and the person finishes it. Rain falls, and skills settle out of it. From there they go on to review and install **[adam]**. The search is skills.sh's public one, asked only when they press Return, and only with their words **[call]**.

**Installing them.** `npx skills` does the work, in a project or globally. Skills in a project stay maintainable through its `skills-lock.json`. Claude's plugins are handled the same way, and there is a security check **[adam]**. How it works is **[call]**:

1. Enter `owner/repo`, a Git link, or choose a folder.
2. Operator runs the tool in a folder of its own, where no agent looks. Nothing from the skill is run.
3. The person sees every skill in that repository, and reviews the ones they want: what rating services say, Operator's own facts, and every file.
4. They choose some or all of them, a project or everywhere, and the agents. They see the exact command and the folders it changes. INSTALL runs it.
5. Operator compares the result with what was reviewed. A skill that differs is taken out again.

Each skill whose source is known links to its repository and to its folder there. Reviewing a whole collection and installing some of it is the usual way for adam **[adam]**. Skills that weren't reviewed can be installed too, and their number is shown **[call]**.

The ratings come from Gen, Socket and Snyk through skills.sh, for public GitHub repositories only. Operator shows who said what, and keeps "not checked" apart from "nothing found". A flagged or unchecked skill can be installed, but only after the person ticks that they've read what it can do.

An existing skill is never overwritten. The tool would do that without asking, so Operator looks first. The tool's version is fixed in Operator. It needs Node, and Operator says so, with help, if it's missing (section 5.10). In a project, `skills-lock.json` is the only record of where a skill came from: Operator keeps no second one, and never commits.

**Updating them.** Only when asked. The new version is staged and reviewed like a new skill, with what changed.

**Removing them.** Only from the person's own and project folders, after a confirmation that shows the folders and the agents that lose it. If the entry is a link to a shared folder that the tool doesn't know, only the link is removed.

**Claude's plugins.** Claude Code's own `claude plugin` commands stage, install, update and remove them. They can run code without the agent deciding to, so review lists every hook, server, monitor and program they bring. No service rates them, and the screen says so.

### 4.10 Which agents, and what happens with the others

v1 covers Claude CLI, Claude desktop, Copilot CLI, Ollama and Apple's on-device model **[adam]**. Claude cloud is left out of the first version **[adam]**. Apple's model is watched at its source, in Apple's own `fm` tool, and not only through apfel, which adam also uses **[adam]**. adam works in a terminal wherever possible, apart from VS Code and Claude desktop **[adam]**, so v1 covers terminal chats for both **[call]**, and live usage of Ollama's server **[adam]**.

People should know which agents they can and can't use, and get help when they try one that won't work **[adam]**. How it works is **[call]**:

| Agent and platform | Status | What is missing, and why |
|---|---|---|
| Claude CLI | Works in v1 | |
| Claude desktop | Limited, v1 | macOS only. It adds names and labels to sessions the CLI platform finds |
| Copilot CLI | Works in v1 | |
| Ollama app | Planned, after v1 | No tokens or context use: the app doesn't record them |
| `ollama run` | Limited, v1 | Seen only while it runs and Operator is open. Ollama keeps no record of these chats |
| Ollama server | Limited, v1 | Loaded models, requests and tokens, kept as daily totals by Operator. No way to tell which program asked. Requests and tokens need Ollama 0.41, which isn't out yet |
| apfel server | Planned, after v1 | Requests and rough token counts. No prompts, and no way to tell which app asked |
| `apfel --chat` | Planned, after v1 | Seen only while it runs. apfel saves no chats |
| One-off `apfel` prompts | Can't | They leave no record |
| Claude cloud | Planned | Needs an official way to list your own sessions (section 8) |
| Apple's `fm chat` | Limited, v1 | macOS 27 only. It saves chats in `~/.fm/sessions`. They have no tokens, and no times for single messages |
| Other apps that use Apple's model | Can't | No record of it was found that Operator could read |
| Codex CLI | Limited, after 0.1.2 | It doesn't record when it asks for permission, so the rabbit shows only for its questions |
| Grok CLI | Limited, after 0.1.2 | In an editor it counts as running only while it works. Skills from its plugins don't show |
| OpenCode CLI | Limited, after 0.1.2 | It doesn't record when it asks for permission, or how much the model can hold |
| Pi CLI | Limited, after 0.1.2 | It never asks for permission, and doesn't record the branch or its version |
| Gemini CLI, Cursor | Not yet | Nobody has checked what they record |

The list for agents without a plugin is a data file in `plugins/`. The rest comes from the manifests. The PLUGINS screen and `docs/supported-agents.md` show the same list.

A platform that can't run says which of five things is wrong: not installed, wrong system, no data yet, needs setup, or data in a form Operator can't read. Each has plain words and one next step. If the person has an agent Operator doesn't support, it says so by name. It checks only whether that agent's folder exists, and reads nothing in it.

### 4.11 A plugin's page and its two files

Each agent in PLUGINS has a page that shows what has to be installed for each client, any change to the computer, its settings, and a document, in the way VS Code shows an extension **[adam]**. Every plugin has the same structure: a document in a standard form, and JSON that Operator reads and uses **[adam]**. The details are **[call]**, built in ticket 23:

- `operator.plugin.json` has every fact: clients, requirements, changes to the computer, settings, limits and access. Operator builds the page from it. Each fact is written once.
- `README.md` explains what you see, how it works, what happens to your data, and what to do when something is wrong, always under those headings. A script adds the facts from the JSON, so it is complete on GitHub too.
- A document is treated as if a stranger wrote it. HTML in it never runs, pictures don't load, and links open only in the browser and only to `https:`.
- Every plugin in the repository has both files, the demo included, with no exception **[adam]**. The checks fail for one that hasn't. One from outside still works without a document, and its page says so.
- There is documentation for people who want to add a plugin **[adam]**: a contributor's guide, a reference written from the schema, and a template that passes the same checks.

## 5. Look and feel

### 5.1 Layout

A constant sidebar, as normal **[adam]**. Labels are plain words, so the app is usable without knowing the film. SKILLS appears after v1, between ACTIVITY and PLUGINS **[call]**.

```
┌──────────────┬────────────────────────────────────────────────┐
│ OPERATOR     │ o  +   7    =  /     :   x  0    #   -    %    │ rain strip
│              │ 9  <   >    *  3     ;   |  {    }   1    ~    │
│ ▌RAIN        ├────────────────────────────────────────────────┤
│  SESSIONS    │  SESSIONS                 4 running · 212 all  │
│  TOKENS      │ ┌────────────────────────────────────────────┐ │
│  ACTIVITY    │ │ ▓ C  Fix login redirect      ▮▮▮▮▮▯▯▯ 61%  │ │
│  SKILLS      │ │ ░ G  Bump dependencies       ▮▮▯▯▯▯▯▯ 22%  │ │
│              │ └────────────────────────────────────────────┘ │
│              │                                                │
│  PLUGINS     │                                                │
│  SETTINGS    │                                                │
└──────────────┴────────────────────────────────────────────────┘
```

### 5.2 Rain

**Each stream is a link to a UI element [adam].** The only rain that isn't one is the quiet fill around sessions on the RAIN screen, and pointing at that picks the session it surrounds. A screen registers its elements as targets:

```ts
interface StreamTarget {
  id: string
  label: string                   // shown on hover and read by screen readers
  weight: number                  // 0 to 1: brightness and length
  speed: number                   // 0 to 1
  accent?: string                 // default: the palette's rain colour
  glyphs?: string                 // default: the set chosen in Settings
  activate(): void                // open it, or scroll to it and focus it
}
```

If there are more columns than targets, targets repeat. If there are fewer, the heaviest targets win.

**On every screen load [adam]:**

1. *Falling*, 900 ms: streams fall over the content area. The sidebar never rains and always works.
2. *Resolving*, 500 ms: characters settle and the screen appears underneath.
3. *Settled*: the rain shrinks to a strip four rows high at the top, slow and dim, where every stream stays clickable **[call]**. Without the strip, links would exist for only 1.4 seconds.

Data loads in parallel. If it takes longer than the fall, the fall continues until it arrives. A refresh never replays the rain. Clicking a falling stream activates its target; clicking between streams, or pressing Escape, skips to settled.

**The RAIN screen [call]** is the home screen and the workload monitor: a full-window live rain of the sessions active in the last 24 hours. Each session is several streams side by side **[adam]**, so a busy session looks busy.

Which streams a session has is a proposal **[call]**:

| Stream | One for | Links to | Falls fast while | Length |
|---|---|---|---|---|
| Main | The conversation; always there, with the agent's sigil at its head | The session | The session is running | Share of the context window in use |
| Tools | All tool calls | Tools, in the session's detail | A tool was called in the last minute | Number of calls |
| Files | All files changed | Files, in the session's detail | A file changed in the last minute | Number of files |
| Subagent | Each subagent running or finished in the last 10 minutes | That subagent, in the session's detail | It is running | Its tool calls |
| Skill | Each skill used, most recent first | That skill in SKILLS; in v1, the session's detail | It was used in the last minute | Times used |
| About | A fact about the session: project, branch, model, prompts or status | The session | The session is running | Fixed |

Every session falls as at least three streams **[call]**, because adam wants a session to run over several. A quiet one is filled up with About streams, in the order given.

The marks here stand in for whichever set is chosen.

```
  one session, busy          another, ended
 ┌───────────────┐          ┌─────┐
  o  7  /  =  +               x
  <  *  3  :  >               #
  {  }  -     %               1
  |     ~
  C  ⚒  ≡  ◊  ✦               G
 main │  │  │  └ skill        main
    tools │  └ subagent
        files
```

- A session's streams stay together, in the order above, with an empty column between sessions. They share the agent's colour, with the main stream brightest.
- Brightness is how recently the stream did something. An ended session drops its tools, files, subagents and skills. Ended and stale sessions drizzle: they fall slowly, but never stop **[call]**.
- At most 8 streams per session: main, tools, files, then up to 5 subagents and skills, most recent first. When the window is short of columns, skills go first, then subagents, files and tools. Sessions are left out only when each has just its main stream.
- A plugin that reports no `threads` still gets a main stream and two About streams.

- Each stream repeats its trail, with a gap of about a quarter of its length, over a faint resting column. One drop per stream looked empty in the prototype.

Pointing at or focusing any stream decodes that session **[adam]**: each stream spells its own label downwards while the rain goes on falling, and a panel of fixed height below gives the session's title, agent, platform and context use, with a button for each stream. What a click does depends on the layout (below). On touch, the first tap decodes and the second counts as the click.

**Five marks [adam, being built]:** every session becomes exactly five columns, and the mark at the top of each says one thing. This replaces the table above once it is merged. adam chose it from a [moving mock-up](https://claude.ai/artifact/Q2MsrP79NmV2BGcgNMvqia):

| Column | Says | When it isn't known |
|---|---|---|
| 1 | The agent | Always known |
| 2 | Where it runs: terminal, desktop app, editor, cloud or in the background | A question mark |
| 3 | Its state: working, waiting for the person, ready, or ended | What `status` tells, and no more |
| 4 | What it is doing, such as reading, editing or running a command | A question mark |
| 5 | How full its context is **[adam]**: a cup, empty below 50%, half filled from 50% and nearly full from 80%. The column's length shows it too | A question mark |

- **The order is random [adam]:** each session has its five columns in an order of its own, so the marks don't line up into a pattern. A setting puts them in the order above, led by the agent. A session keeps its order for as long as it is there **[call]**, so nothing jumps when sessions are read again.
- The marks stay still while the rain falls. Each has its session's own colour, and each column a slightly different tone, so they can be read without standing out **[adam]**. Only the rabbit is white. Letters are the default, and a setting shows icons instead **[adam]**. Icons are our own drawings, never a company's logo.
- In a narrow window the columns give way in this order: where it runs, context, what it is doing, state. The agent always stays.
- The counts of tools, files, subagents and skills lose their own columns. They are listed when the person points at the session.
- **The white rabbit [adam]** is one white character, an upside-down R whose legs are the ears. It hops down through the columns of a session that is blocked until the person answers a question or gives a permission, and only then. A session that has finished its turn shows *ready*. The state mark is the same character, standing still, and with reduced motion that is all there is.
- Nothing is guessed. A platform that can't tell whether a session waits never gets a rabbit.
- Sessions are read every 10 seconds, so a rabbit can come or go that late.

**The fill [adam]:** quieter rain fills the space around each session's streams, in both layouts, and the whole screen when there are no sessions. It has the session's colour, smaller characters, no bright heads and no marks, and it leaves the top row empty, so the sessions stand out. Background rain in Settings (`rainFill`) makes it denser, thinner or none.

**Two layouts, chosen from the [prototype](https://claude.ai/artifact/XRkWXk6Z9fK7Gj3NJTEoFA) [adam]:**

- **Downpour:** all sessions side by side, floor to ceiling.
- **Monitors:** a wall of framed screens, one per session, with its title below. Running sessions get larger screens.

**The rain is continuous [adam].** The app opens in full-page rain, with no titles and nothing below it, and it falls until the person does something:

- A click, Enter or an arrow key shows Downpour. Pointing alone doesn't **[call]**. A session that waits for the person shows all the same: its white rabbit hops down through its own columns, as small as in Downpour **[adam]**. It gets its columns however many sessions there are.
- In Downpour, pointing at a session spells it out in place, while its rain keeps falling.
- A click in Downpour opens Monitors, with that session lit. A click in Monitors opens the session.
- Escape goes up one level at a time: Monitors, Downpour, full-page rain **[adam]**. DOWNPOUR and FULL RAIN, in the help, go straight there.

**Forever, or for a while [adam].** A setting, THE RAIN FALLS, says whether the rain settles into Monitors by itself. *Forever* is the default **[call]**. *For a while* settles after 6 seconds, 30 seconds, 1 minute or 5 minutes, starting at 6 seconds. The count starts over while someone reads a session, and stops while the window is hidden. This replaces the first idea, where the app always settled after one cycle.

When the layout changes, each group glides to its place over 1.3 seconds, slightly staggered, and its frame and title fade in once it lands. The streams never stop falling.

Each screen has its own layout until Operator closes, and every launch opens in the rain **[call]**. With reduced motion there is no full page, and it opens in Monitors. In accessible mode the rain falls once, for about three seconds, and then settles into Monitors and stands still **[adam]**.

**Screen size [adam]:** both layouts are worked out from the space there is, and again whenever it changes. No sizes are fixed for particular devices. The widths below are the window's, after UI scale.

| Window | What changes |
|---|---|
| Under 560 px wide | Downpour stacks into bands. The sidebar becomes a row of icons. |
| 560 to 900 px | The sidebar shows icons only. |
| Over 900 px | Full sidebar. |
| Under 560 px tall | The decode panel moves beside the rain. |
| Very large | Characters grow up to 26 px wide, then more columns appear. They never stretch. |

Monitors has no fixed number of columns. It tries running and quiet sessions side by side and stacked, with every column count, and keeps the arrangement whose screens are closest to 1.15:1. A running session gets 1.4 to 4 times the space of a quiet one. In the prototype this held up from 390×760 to 3440×1440.

A monitor is at least 96×78 px. When they don't all fit, ended sessions become title-only bars, then idle ones do, and only then are the least recent left out, as `+12 MORE`. While a window is being resized the rain keeps falling and groups slide to their new places.

**Several monitors.** Sessions are split across the monitors, and each one appears on one screen only **[adam]**. The rest of this list is **[call]**:

- With one screen in use, the main window shows every session.
- ALL SCREENS, in the help on RAIN, opens a wall on every other screen: rain only, edge to edge, with no sidebar. It is off until asked for, because covering someone's screens unasked is rude. Then it is remembered.
- The main window takes a share like any wall. Running sessions are spread evenly, and bigger areas take more. A session stays on its screen while both exist.
- The main window keeps its share while it shows another screen, such as SESSIONS, so looking around doesn't reshuffle the walls. SESSIONS always lists every session.
- The panel below the rain counts everything and says how many are here: `9 RUNNING · 4 ON THIS SCREEN`.
- Each wall has its own layout, and settles by the same setting.
- In a wall's Monitors, clicking a stream opens it in the main window. Escape goes up as in the main window, and from the full page closes that wall, and its sessions move to the others.
- Unplugging a screen moves its sessions to the others, the main window included. Plugging it back in brings its wall back.

RAIN has no bar of its own: the rain fills the window. Its controls, FULL RAIN, DOWNPOUR, MONITORS, ALL SCREENS and REFRESH, are at the top of the help and show only while it is open **[adam]**. The panel below the rain shows sessions running, tokens today and how many sessions didn't fit, while no session is being read **[call]**. It doesn't show cost today: agents record cost per session, not per day, so the figure would be a guess. If some agents don't report daily tokens, the line says which ones it covers.

**Shorthand [adam, later]:** a stream's characters will spell a compact code for what it is, readable to someone who knows it. The engine takes each stream's characters from one function, `glyphsFor(target)`. Ticket 13 adds the row to it.

**Patterns [adam, later]:** recognising patterns in the rain that give away data about a session. It has no ticket yet. Ticket 13 is the natural place to start, because both decide what the characters say.

### 5.3 ASCII

ASCII renders appear throughout **[adam]**: a boot sequence (at most 2 s, once per launch, any key skips), a header for each screen, empty states, errors, loading, and a breaker-switch confirmation for destructive actions. Bars, sparklines and the activity heatmap are block characters. Recharts is used only for the token chart over time.

There are three kinds. The start-up is an old-school operator's cord switchboard **[adam]**, line art seen from the front, with plugs rising on their cords (`src/ascii/cord-board.ts`). Headers, empty states and confirmations are small solid models that turn slowly, drawn as characters (`src/ascii/solids.ts`). Errors, loading and stale data are still art in `src/ascii/art/*.txt`, at most 80 columns by 16 rows. The subjects come from telephone switchboards (ticket 21). All of it goes through components that hide the art from screen readers and supply a text alternative.

### 5.4 Colour

The colours are adjustable, because not everyone loves electric green **[adam]**. adam likes how the prototype's colour settings work **[adam]**, so this section follows them. Settings → Appearance has:

- **Presets:** Phosphor (green, the default), Amber, Ice (cyan), Ultraviolet, Ember (red), Bone (near-white). Picking one sets the accent and background and clears any agent colours you chose.
- **Custom:** pick any accent and any background. The preset then shows as Custom, and agent colours you chose stay. One function derives every other colour from those two. A light background gives dark text and turns the glow off.
- **Per agent:** the first agent takes the accent itself, and the others take shades either side of it, so they follow when the accent changes. Those shades skip red, because it means an error. Each agent can be given its own colour, and MATCH AGENTS TO THE ACCENT clears those choices.
- **Rain characters:** Katakana (the default) or Switchboard **[adam]**. The change shows at once, everywhere there is rain.
- **Effects:** glow, rain speed and rain density as sliders, scanlines on or off, falling rain on or off, and a button that plays the start-up again.

Changes apply live, without a restart. Text always meets 4.5:1 contrast with its background: if the chosen accent would fail, text uses an adjusted shade and the settings page says so. Errors and warnings keep their own colours, chosen to differ from the accent, and always have a word or symbol as well.

Components use only `--op-*` CSS variables. A hex colour in a component file is a lint error.

### 5.5 Load sounds

Sounds play as the app boots and as screens load **[adam]**. They come after v1 **[call]**, in ticket 16.

adam asked for sounds from the film. Its audio is copyrighted and this repo is public, so Operator makes its own in that style: they are generated by the app, with no audio files and no samples.

| Moment | Sound | Length |
|---|---|---|
| Boot | A dial-up style handshake that drops into a low hum | 2.6 s with the hum's tail; fades out if boot is skipped |
| A screen loads | Glassy drops fall with the rain, then lock as the screen resolves. Each screen falls to its own note | 0.9 s of falling, then the lock |
| Downpour turns into Monitors | A relay clack as each session lands, at most 12 | The glide, 1.3 s |

- These are the [prototype's](https://claude.ai/artifact/XRkWXk6Z9fK7Gj3NJTEoFA) sounds. On by default at a moderate volume, with a mute button in the sidebar, and a volume and a button to hear each one in Settings.
- Nothing sounds for refreshes, for agents starting or stopping, or while the window is hidden. This is decoration, not an alert.
- Moving quickly between screens cuts the last sound short. Sounds never pile up.
- Only the main window makes sound, not the walls.
- Reduced motion doesn't mute, but a load with no animation has no sound. Accessible mode is silent, so that nothing plays over a screen reader. So is a locked computer.
- After a start-up that ran to its end, the first screen has no sound of its own, so that the hum rings out.

### 5.6 Voice control, later

Say "hey operator" and tell it what to do **[adam, later]**. It has no ticket yet. To settle when it gets one **[call]**:

- It starts with what the app can already do: open a screen or a session, search, switch layout, mute.
- It is off until switched on, and the screen shows when it is listening. The wake phrase is heard on the computer, and no audio leaves it without the person agreeing.
- Anything that deletes or installs still asks for confirmation on screen.

### 5.7 Accessibility and performance

- With "reduce motion" set in the system, or rain off, screens appear at once and the strip and RAIN screen are still.
- In accessible mode only RAIN and the walls move, once, when they open. All of it ends within the 5 seconds that WCAG 2.2.2 allows.
- Canvases are hidden from screen readers. Each strip and RAIN stream has a real button, reachable with one Tab and then the arrow keys.
- Colour is never the only signal.
- Ticket 25 checks all of this against WCAG 2.2, levels A and AA, as W3C's guidance reads it for desktop software **[adam asked for the review]**. What can't be met without changing the look is covered by one setting, accessible mode. By default it follows the computer's request for more contrast. The result is in [docs/accessibility.md](../accessibility.md). Operator says what was tested, and doesn't call itself compliant beyond that **[call]**.
- Rain draws at 30 frames per second at most, stops when the window is hidden, and has a median frame cost under 4 ms at 1440×900 on a 2× display, on an Apple silicon Mac. Each wall is its own window with the same budget.

### 5.8 Easter eggs

adam asked for three **[adam]**: something when you type or say that you need guns, lots of them; something with a red pill and a blue pill; and a white rabbit. The first is in the skills search **[adam]**, built in ticket 15. Ticket 17 has the others, and two that adam added later **[adam]**.

They are nods to the film, not copies: our own drawings, movement and words, and no restaged scenes, for the same reason as the load sounds. adam agreed what each one does **[adam]**. The details are **[call]**:

- **The phrase,** typed into the skills search: the rain lets go of its characters and they pile up as ASCII equipment, from foam-dart blasters to rubber ducks, until the window is full. Saying it aloud waits for voice control.
- **Two fuses, for the red and blue pills:** they wait for the stage in which Operator sends out agents, issue #125 **[adam]**. They are our own design, amber and violet, because the pills are a prop from the film.
- **White rabbit:** it hops through a session that is waiting for you (section 5.2, job 5.8). At most every 20 minutes it also visits an open session that finished without you seeing it, or that is nearly out of context (job 17.3). Then it has its agent's colour and says why it came, so that white only ever means blocked **[adam]**.
- **A fuse for the update:** waits with them. The same two fuses ask whether to update or to stay, each with what it does in plain words.
- **An out:** typed into the skills search, it rings, the cords leave the switchboard, and Operator closes. Escape stops it.

### 5.9 The config file

One file holds everything the person can set, and a second lists every setting with its default **[adam]**. How it works is my proposal **[call]**, built in ticket 22.

- `config.json` is in `~/.config/operator/` on macOS and Linux, and `%APPDATA%\Operator\` on Windows. `OPERATOR_CONFIG_DIR` moves it. It holds only what the person changed, plugins included.
- `config.defaults.json` beside it lists every setting with its default, what it can be and what it does. Operator rewrites it, so it always matches the version that is running. `config.schema.json` gives editors the explanations and allowed values.
- There is one source for all of this: the `CONFIG` map in `core/config.ts`. A new setting is one entry there.
- What the app remembers for itself, such as which screens have a wall, is in `state.json` in the app's data folder.
- The file and the Settings screen are two ways to change the same thing. An edit in one shows in the other at once.
- A missing setting uses its default. A wrong one uses its default too, and Settings says so. Operator never overwrites a file it can't read.
- No secrets go in the file.

**Secrets**, such as API keys. A person can have one read from an environment variable, so that it isn't saved in the config **[adam]**. Nothing in the first version needs a secret, so this is built with the first feature that does, probably in ticket 12. The details are a proposal **[call]**:

- A plugin asks for one with a setting of type `secret`. For each, the person chooses an environment variable or the system's keychain.
- `config.json` holds only the variable's name: `"token": { "env": "MY_TOKEN" }`. A plain value there is refused, with a message that says where it belongs.
- No variable is used unless the person names it, even a well-known one: using someone's key can cost them money.
- Settings shows FOUND or NOT FOUND, never the value. An app opened from the Dock or a menu doesn't see variables set in a shell, so NOT FOUND says that too.
- The value goes only to the plugin that asked. It never reaches the window, a log, or any file Operator writes, apart from the encrypted one for the keychain choice.

### 5.10 Changes outside Operator

When Operator needs something changed on the person's computer or in their environment, it is open about it and helps as much as it can **[adam]**. How that works is **[call]**:

- **Say it first.** What changes, why Operator needs it, and what happens without it. This is in the app, where the person meets the need, and not only in the docs.
- **Help.** The exact command to copy, or the exact place in the system's settings. Then CHECK AGAIN, which says what it found.
- **Say how to undo it**, or that there is no known way.
- **Never silently.** Operator doesn't change environment variables, shell files, system settings, services or another program's settings. It doesn't run `sudo`. The person does those, or doesn't.
- **What Operator does itself** happens only after a button that says what it will do: UPDATE for a clone, and installing, updating and removing skills, which shows the exact command first.
- **Every setting Operator has is in the app**, in SETTINGS or PLUGINS, and not only in the config file **[adam]**.
- A setting that would record what people type is never suggested without saying so plainly.

Ticket 23 builds the page that shows this.

### 5.11 Keyboard and help

`?` or `h` opens a help panel over any screen. The screens have hot keys, and the rain can be steered from the keyboard **[adam]**. The rest is **[call]**, built in ticket 24:

- The panel says what the screen shows, which keys work there and what the marks mean. A button opens it too.
- `1` to `6` open the screens. In the rain, arrows choose a session and a column, Enter opens it, `r` goes to the next session that waits for the person, and `m` switches the layout.
- Single keys never act while someone types or holds Cmd, Ctrl or Alt, and a setting turns them off for people whose screen reader or speech control needs those keys.
- No key deletes, clears or saves anything.
- One list of keys drives the app, the panel and `docs/keyboard.md`.

### 5.12 The Mac's menus and menu bar

The Mac's own menus hold the settings, the screens, the rain's controls and the help, and an icon at the right of the menu bar shows when a session waits for the person **[adam]**. The rest is **[call]**, built in ticket 26:

- A menu item does what its control in the window does, and adds nothing. Its keys come from the one list of keys (5.11).
- The icon is our own drawing: quiet rain, or the rabbit's upside-down R when a session waits, with a number when more than one does **[adam]**. It never moves.
- Its menu shows no session names unless the person asks for them in SETTINGS, where the icon can also be switched off.

## 6. Failure behaviour

| Situation | What the person sees |
|---|---|
| Installing or updating a skill fails part-way | The folders and the lock file are as they were before. The error says what the tool reported. |
| Node, or Claude Code for its plugins, is missing | What is needed and why, the command to copy, and CHECK AGAIN. Seeing and reviewing installed skills still works. |
| No agent data on this machine | An ASCII empty state listing what each plugin looked for |
| A screen is unplugged | Its wall closes and its sessions move to the screens that are left, the main window included. |
| One plugin crashes | Its sessions stay, marked STALE. Others are unaffected. PLUGINS shows the error. |
| An agent we don't support is installed | PLUGINS names it and says why it can't be watched yet |
| An agent changed how it stores data | "This version stores its data in a way Operator can't read", with a link to report it. Other agents are unaffected. |
| A corrupt transcript | That session is skipped and written to the plugin's log. From ticket 20 it is also counted in PLUGINS as "1 unreadable" |
| A very large history | The window stays responsive. Sessions appear when the scan ends. |
| Archiving or deleting a running session | Refused: "This session is still running." |
| A wrong or unknown setting in `config.json` | That setting uses its default. Settings names it and says what it takes. |
| `config.json` isn't valid JSON | The last good settings stay, or the defaults at start-up. Settings gives the line, and saves nothing until it is fixed. |
| Two enabled agents share a sigil | The later package is refused, with the reason in PLUGINS |

## 7. Testing

- Pure logic (`core`, parsers, rain engine, palette) has Vitest unit tests.
- Every platform plugin runs the shared contract test kit (`core/contract/testkit.ts`) against its fixtures.
- Playwright runs the built app with the `demo` package, which supplies fake sessions. CI never needs real agent data.
- Fixtures are invented or anonymised. No real transcripts are committed: the repo is public.

## 8. Open questions

1. **Claude cloud sessions** (not in v1 **[adam]**)**.** Anthropic's docs describe `claude --teleport`, an interactive picker, and a Compliance API for organisations. No documented way for one person to list their own cloud sessions from a program was found on 2026-12-31. Ticket 12 starts with a short investigation, and adam decides from its result.
2. **Signing.** Settled: macOS builds are ad-hoc signed, with no registered Apple developer account **[adam]**, as gridwatch PR #48 does. So Electron's own updater can't be used on macOS. The first releases are for Apple silicon Macs only, installed with Homebrew from this repository **[adam]** or from the release page. Windows, perhaps through Chocolatey, and Linux come much later **[adam]**. A clone updates from a button **[adam]**. Doing the same for an installed app has to be tried on a Mac first (ticket 10).
