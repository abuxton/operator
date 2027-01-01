# 23: A page for every plugin

**Needs:** 02, 20. **Spec:** sections 4.3, 4.11, 5.10.

## Outcome

Every agent in PLUGINS has its own page, much as an extension has in VS Code **[adam]**. It says what has to be installed for each client, such as the terminal or the desktop app. It shows anything that has to change on the computer and how to undo it, holds the settings, and opens the plugin's own document. Every plugin is built the same way, with no exception **[adam]**, so the next one gets its page for free. A contributor can write that next one from the documentation alone **[adam]**.

## Approach

adam asked for this on 2027-01-01: a standard document, and JSON that Operator reads and uses. Much of the JSON is there already. What is built now:

| Fact | Where it lives | What is missing |
|---|---|---|
| Name, clients, systems, limits | `operator.plugin.json` | Nothing |
| Settings | `operator.plugin.json`. PLUGINS draws a control for each, and `config.json` keeps the values | Nothing |
| Files and network it uses | `access` in `operator.plugin.json` | Environment variables it reads |
| What has to be installed or changed | Nowhere, or in the help of a setting | All of it |
| A document | Nowhere | All of it |
| Agents with no plugin | `plugins/support.json` | Nothing. They get no page |

So a plugin ships **two standard files, and no third**:

- **`operator.plugin.json`** has every fact Operator acts on or shows by itself. It gains what has to be installed, what has to change, and the variables it reads.
- **`README.md`** explains, in a fixed set of headings. It repeats no fact from the JSON by hand. A script writes those into a marked part of it, so that it also reads well on GitHub.

Operator's own settings stay in `core/config.ts` with `docs/configuration.md`. They aren't a plugin's.

Two ways to show the document were considered. Turning it into HTML is what gridwatch does, and needs a sanitiser that has to be right every time. **Chosen [call]:** read it into a list of known parts and draw each with our own components. HTML is then never run, and the page follows the person's colours and text size. gridwatch's `marked` does the reading, so it is a library we already agreed to **[adam]**.

This takes over job 20.4. Its rules are in spec section 5.10.

## Out of scope

Installing or changing anything for the person. A marketplace or ratings. Loading plugins from outside the app, and the guide to that (11). Pictures in documents. Pages for agents without a plugin. Translations.

## Job 23.1: The two files

**Files:** `core/contract/manifest.ts` and test, `core/plugin-doc.ts` and test, `scripts/plugin-docs.mjs`, `vite.config.ts`, `plugins/*/{operator.plugin.json,README.md}`, `docs/supported-agents.md`, `core/support.ts`, `CLAUDE.md`, `package.json`, spec section 4.3

**Build**
- An agent and a platform may each have `requires`, a list of at most 8. What an agent lists counts for all its clients; what a platform lists is for that client.

```ts
interface Requirement {
  kind: 'install' | 'environment' | 'system'  // a program; a variable; a setting of the system or another program
  title: string           // 'Ollama 0.41 or newer'
  why: string             // and what happens without it
  how: string
  command?: string        // one line. Shown and copied, never run
  link?: string           // https only
  undo: string            // says so if there is no known way
  undoCommand?: string
  optional?: true         // the plugin works without it, and shows less
}
```

- `access` may have `env: { name: string; use: string }[]`, the variables that a person may set and the plugin reads, such as `COPILOT_HOME`. Variables that are only for tests stay out. It is only shown for now. Tickets 11 and 12 use the same list to limit what a plugin can read.
- All of this is optional, so the contract stays at version 1.
- `README.md` starts with `# <the plugin's name>` and one paragraph. Then come these headings, in this order: `What you see`, `How it works`, `Your data`, `If something is wrong`. Nothing else is at that level. 100 KB at most. No HTML and no pictures, apart from the two comments below.
- Under `How it works`, between `<!-- facts -->` and `<!-- /facts -->`, `npm run docs:plugins` writes requirements, settings, limits and access from the JSON. `lint` fails while that part is out of date, a heading is missing or a bundled plugin has no document.
- The build copies each `README.md` beside its manifest. `docs/supported-agents.md` links to them.
- **Every plugin in the tree is refitted in this job, with no exception [adam].** On 2027-01-01 that means:

| Plugin | Requirements | Changes to the computer |
|---|---|---|
| Claude | Claude Code for `claude/cli`. The Claude app for `claude/desktop`. That it needs Claude Code switched on is a switch in Operator, so it stays in `limits` | None |
| Copilot | Copilot CLI, or Copilot in VS Code | None |
| Ollama | Ollama, for both platforms. Version 0.41 for the totals of `ollama/server`, as optional. The port is a setting | Its server running, as `system`, because with Homebrew it then starts at each login |
| Demo | `OPERATOR_DEMO=1`, as an `environment` requirement, with how to stop it | That variable, only for the run it is typed in front of |

- Check each against the plugin's code before writing it, variables included.
- `scripts/plugin-docs.mjs --check` is part of `lint`, so CI runs it. It goes through every folder in `plugins/`, demo included, and has no list of exceptions. It fails if either file is missing, the JSON doesn't match the schema or has a field that the schema doesn't know, a platform has no `requires`, or the document is wrong. A plugin that truly needs nothing writes an empty list, so leaving it out is never an accident.

**Tests**
- A folder in `plugins/` without a manifest, without a document, or with a platform that has no `requires` fails the check by name. So does the demo if its document is taken away.
- The host itself accepts a manifest without the new fields, for plugins from outside. A requirement without `undo`, with a command of two lines, or with an `http:` link is refused.
- A command that starts with `sudo` needs a `how` that says it asks for a password.
- A document with a missing, extra or misplaced heading is refused, and the message names it.
- Running the script twice changes nothing. Changing a setting's help makes `lint` fail until it is run.
- The packaged app holds every document but the demo's, which isn't packaged.

**Done when:** tests pass, and each document reads well on GitHub.

## Job 23.2: Show a document safely

**Needs:** 23.1. **Files:** `core/read-document.ts`, `src/screens/Plugins/Document.tsx` and tests, `core/api.ts`, `electron/plugin-setup.ts`, `electron/plugins/`, `package.json`

A document is treated as written by a stranger, because one day it may be (11).

**Build**
- A new call, `plugins.document(packageId)`, gives the text. The window sends an id, never a path. Only `README.md` in that package's own folder is read, not through a link to another place, and no more than 100 KB.
- `readDocument(text)` in `core/read-document.ts`, a file of its own so that the main process doesn't load `marked`, uses `marked`'s lexer only, and returns a list of our own types: headings, paragraphs, lists, tables, code, bold, italics, inline code and links. Anything else, HTML and pictures included, becomes plain text or is left out. The facts part is left out too: the page shows those live.
- `Document.tsx` draws them with React elements. Nothing uses `dangerouslySetInnerHTML`.
- A link opens in the browser, `https:` only, through the existing `openExternal`. Its address shows on hover and on keyboard focus. Links to other files, and any other kind, are plain text.
- The facts part is found by the marks that `core/plugin-doc.ts` already has. `lint` checks bundled documents only, so `readDocument` copes with any text.
- `marked` is new to the app, so run `npm run docs:licences`.
- Code blocks have COPY and no way to run them. Headings start at the right level for the page.
- No document, or one that can't be read: "This plugin has no document", and the rest of the page works.

**Tests**
- `<script>`, `<img onerror>`, `javascript:` and `file:` links, and a picture from the web each do nothing and load nothing.
- A document that is a link to another file, or over the limit, isn't read.
- Lists nested 1,000 deep and a 100 KB line don't freeze the window.
- Each bundled document is drawn with nothing left out but the facts part.

**Done when:** tests pass.

## Job 23.3: The page

**Needs:** 23.1, 23.2. **Files:** `src/screens/Plugins/`, `src/screens/Settings/About.tsx`, `e2e/plugins.spec.ts`

**Build**
- PLUGINS stays a list: each agent with its switch, its clients, their states and any problem. Each agent's name, and DETAILS beside it, open its page. BACK and Escape return to the same place in the list.
- The page, from top to bottom:

```
 C  CLAUDE   1.0.0                                    [ ON ]
 One line from the document.

 REQUIREMENTS        Claude Code  READY
                     Claude desktop  NOT AVAILABLE
                       Claude desktop app
                       why, how, [COPY] command, how to undo
                       [CHECK AGAIN]  Checked at 11:32. Not found.
 CHANGES TO YOUR     None needed.
 COMPUTER
 SETTINGS            one control for each, by client
 LIMITS              what it can't show
 ACCESS              files, network and variables it uses
 ABOUT               the document
 LOG
```

- Requirements are grouped by client. An agent's own come first, marked as for all of them. `install` goes under REQUIREMENTS. `environment` and `system` go under CHANGES TO YOUR COMPUTER, which says "None needed" when there are none.
- A client's state comes from `detect`, as now. Operator doesn't claim to have checked a single requirement: CHECK AGAIN looks for the client again and says what it found.
- Settings move from the list to the page. A problem in the list links to the part of the page that helps, such as REQUIREMENTS for `not-installed`.
- An `optional` requirement is marked OPTIONAL and doesn't look like something missing. `undoCommand` has its own COPY.
- An OFFLINE client shows its reason, and links to CHANGES TO YOUR COMPUTER if it has any there.
- The line under the name is the document's first paragraph. Without a document there is no line.
- A change from elsewhere never replaces what is being typed in a setting, as now (PR 69).
- Operator never runs a command shown here.
- UPDATE in About already says what it will do. Add how to go back: after an update, the command that returns to the earlier commit, with COPY.
- Each section is a rain target, and the page calls `useStreamTargets`.

**Tests**
- Playwright, with the demo: open a page, change a setting, go back, and the list is where it was. The keyboard alone can do the same.
- A client that isn't installed shows its requirement without another click. COPY copies exactly what is shown.
- A plugin with no requirements, settings or document still has a page that makes sense.
- At the largest text size in the smallest window, nothing is cut off.

**Done when:** tests pass, and every plugin in the tree has a page.

## Job 23.4: Documentation for contributors

**Needs:** 23.1. **Files:** `CONTRIBUTING.md`, `docs/plugins/{guide,reference}.md`, `examples/plugin-template/`, `core/plugin-reference.ts` and test, `scripts/plugin-reference.mjs`, `README.md`, `CLAUDE.md`

adam asked for this on 2027-01-01. It is for plugins that are added to this repository. Ticket 11 adds what plugins from outside need.

**Build**
- `CONTRIBUTING.md`: how to run Operator with invented sessions, branches and pull requests, the checks that must pass, no real transcripts, names or paths, original artwork only, and which licence a contribution is under. It links to the guide.
- `guide.md`: from an empty folder to sessions on screen and a pull request. What to find out first about an agent: where it keeps its data, in what form, and what it doesn't record. Then the two files, `detect`, `scan`, fixtures, the contract test kit, pointing the window tests at an empty folder, removing the agent from `support.json`, and the page as a person will see it.
- It is plain about what reviewers look for: read only, no guesses, prompts never in a log, limits stated, and every change to the computer with its undo.
- `reference.md`: every field of the JSON and every method. The field tables are written by `scripts/plugin-reference.mjs` from the schema, as part of `npm run docs:plugins`, so each field has its description there, and `lint` fails when the page is out of date. Today the descriptions are comments in `core/contract/`, which a script can't read, so they move into the schema.
- `examples/plugin-template/`: both files, an `index.ts`, one fixture and its test, for an invented agent. `scripts/plugin-docs.mjs` takes a folder's name, so `lint` runs it on `examples/` too. It passes the same checks as a real plugin but isn't built into the app.
- CLAUDE.md's "Adding a plugin" keeps the short version and points to the guide.

**Tests**
- The template passes the contract test kit, the type check and `plugin-docs.mjs --check` in CI.
- Copied into `plugins/` under a new id, it shows up in PLUGINS with its page.
- A field in the schema with no description fails the check. Every link in these pages leads somewhere.

**Done when:** tests pass. Then build 19.4, Apple's `fm`, by following the guide and nothing else. Every place where the guide falls short is corrected in the same pull request.

## Task 23.5: Follow it once (person, with Claude)

On a real Mac, follow every requirement and change that the pages show, then undo each one. Correct any that doesn't work as written. Anything that changes the Mac needs the person's yes first.
