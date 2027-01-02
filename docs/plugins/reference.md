# Plugin reference

Every field of a plugin's JSON, every method of its code, and everything it gives back. The [guide](guide.md) says how to use them.

The tables are written from the schemas in `core/contract/`, which also check every plugin as it loads and everything it answers. To change one, change its description there and run `npm run docs:plugins`. A name such as `access.reads` is a field inside another, and `parts[].name` is a field of each item in a list.

- [The two files](#the-two-files)
- [`operator.plugin.json`](#manifest): [Agent](#agent), [Platform](#platform), [Setting](#setting), [Requirement](#requirement)
- [The code](#the-code): [what it gets](#what-activate-gets), [what it gives back](#what-activate-gives-back), [the methods of a platform](#the-methods-of-a-platform), [the methods of an agent](#the-methods-of-an-agent), [problems](#problems)
- [The data](#the-data): [SessionRecord](#sessionrecord), [Thread](#thread), [Usage](#usage), [DayOfTokens](#dayoftokens), [RoughDayOfTokens](#roughdayoftokens), [SessionAnnotation](#sessionannotation), [SessionDetail](#sessiondetail), [Skill](#skill), [SkillFile](#skillfile), [PackageRequest](#packagerequest), [PackageStep](#packagestep), [PackageOffer](#packageoffer), [PackageContents](#packagecontents), [PackageRun](#packagerun), [PackagePart](#packagepart), [InstalledPackage](#installedpackage)

## The two files

Every plugin in this repository has both, in `plugins/<id>/`. `npm run lint` fails for one without.

- **`operator.plugin.json`** holds the facts. A field that isn't below is an error. Each platform has `requires`, even if it is empty.
- **`README.md`** explains. It starts with `# ` and the plugin's name, then one paragraph, then the headings `What you see`, `How it works`, `Your data` and `If something is wrong`. Under `How it works` are the lines `<!-- facts -->` and `<!-- /facts -->`, and `npm run docs:plugins` writes the facts between them. No HTML, no pictures, 100 KB at most.

### Manifest

The whole of `operator.plugin.json`.

<!-- fields: Manifest -->
<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->

| Field | Needed | What goes in it | What it is |
|---|---|---|---|
| `id` | Yes | text | The plugin's id: 2 to 31 lower-case letters, digits and dashes, starting with a letter. Its folder has the same name. |
| `name` | Yes | text, at most 60 characters | The plugin's name. Its `README.md` starts with `# ` and this. |
| `version` | Yes | text | The plugin's own version, such as `1.0.0`. |
| `contract` | Yes | `1` | The version of this contract. |
| `main` |  | text | The built entry file: `index.js`, which the build makes from `index.ts`. Needed when there is a platform. |
| `contributes` | Yes | list of [Agent](#agent) or [Platform](#platform) (at least 1 of them) | The agent, and each place where it runs. |
| `access` | Yes | object | Everything it touches outside Operator. The person sees this list, so it has to be complete. |
| `access.reads` | Yes | list of text | Each folder or file that it reads, such as `~/.acme/sessions`, or what it is in words. |
| `access.writes` | Yes | list of text | The same for what it writes, apart from its own data folder. It is empty for every plugin so far. |
| `access.network` | Yes | list of text | Each address that it talks to, and why. |
| `access.env` |  | list of object | The variables that a person may set and the plugin reads. Ones that are only for tests stay out. |
| `access.env[].name` | Yes | text | The variable's name. |
| `access.env[].use` | Yes | text, at most 300 characters | What it is for. |
| `access.runs` |  | list of object | The programs that `packageCommand` may name. The plugin never starts them: Operator does, after showing the command. |
| `access.runs[].program` | Yes | text | The program's name, without a path. |
| `access.runs[].use` | Yes | text, at most 300 characters | What Operator runs it for, and what it changes. |
| `access.runs[].least` |  | text | The oldest version that will do. |
| `access.runs[].setting` |  | text | The `key` of the setting, of one of its platforms, where the person can say where the program is. |

<!-- /fields -->

### Agent

<!-- fields: Agent -->
<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->

| Field | Needed | What goes in it | What it is |
|---|---|---|---|
| `kind` | Yes | `"agent"` | Says that this entry is an agent. |
| `id` | Yes | text | The agent's id: 2 to 31 lower-case letters, digits and dashes, starting with a letter. No other plugin may have it. |
| `name` | Yes | text, at most 60 characters | The agent's name, as people know it. |
| `sigil` | Yes | text | One printable character that stands for the agent in lists and leads its columns in the rain. No other plugin may have it. |
| `icon` |  | text, at most 600 characters | Its icon, for people who chose icons instead of letters: one SVG path in a box of 24 by 24, drawn as lines. Your own drawing, not a company's logo. |
| `glyphs` |  | text | 4 to 16 characters that its rain favours. |
| `requires` |  | list of [Requirement](#requirement) (at most 8 of them) | What all its platforms need. |
| `noSkills` |  | `true` | Set it when the agent has no skills at all, and you have checked. Without this and without `listSkills`, Operator says that it doesn't know where they are. |
| `packages` |  | text | The agent's own word for the packages that people install for it, such as `plugin`. Set it when the agent has `packageCommand` and the methods beside it. |
| `skillsId` |  | text | The agent's name in `npx skills`, which installs skills for it: what `npx skills add --agent` takes. Use `universal` for an agent that reads `.agents/skills` and that the tool doesn't know. Without it, Operator can't install skills for the agent. |

<!-- /fields -->

### Platform

<!-- fields: Platform -->
<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->

| Field | Needed | What goes in it | What it is |
|---|---|---|---|
| `kind` | Yes | `"platform"` | Says that this entry is a platform: one place where the agent runs. |
| `id` | Yes | text | `<agent id>/<name>`, such as `acme/cli`. |
| `agent` | Yes | text | The id of its agent, the same as in front of the `/`. |
| `surface` | Yes | `cli`, `desktop`, `cloud`, `ide` or `other` | What kind of place it is. |
| `name` | Yes | text, at most 60 characters | Its name in PLUGINS. |
| `os` |  | list of `darwin`, `win32` or `linux` (at least 1 of them) | The systems it works on: macOS, Windows and Linux, in that order. Without this, all of them. |
| `settings` |  | list of [Setting](#setting) | What the person can set. PLUGINS makes a control for each. |
| `requires` |  | list of [Requirement](#requirement) (at most 8 of them) | What only this platform needs. In this repository it is always there, and empty if there is nothing. |
| `limits` |  | list of text, at most 200 characters (1 to 6 of them) | What the person can't see here, and why, each in a short sentence. It labels the platform LIMITED. |

<!-- /fields -->

### Setting

<!-- fields: Setting -->
<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->

| Field | Needed | What goes in it | What it is |
|---|---|---|---|
| `key` | Yes | text | What the code and `config.json` call it. A letter, then up to 40 letters and digits. Changing it later loses what people had set. |
| `label` | Yes | text, at most 60 characters | Its name in PLUGINS. |
| `help` |  | text, at most 300 characters | What it does, and what happens when it is empty. |
| `type` | Yes | `text`, `folder` or `toggle` | The control for it. A `folder` is picked in the system's own window, and `~` at its start becomes the home folder. |
| `default` |  | text or true or false | Its value until the person sets one: true or false for a `toggle`, text for the others. Without one, the code gets nothing for this setting. |

<!-- /fields -->

### Requirement

Something the person has to install or change. Operator shows it and never does it.

<!-- fields: Requirement -->
<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->

| Field | Needed | What goes in it | What it is |
|---|---|---|---|
| `kind` | Yes | `install`, `environment` or `system` | `install` is a program. `environment` is a variable. `system` is a setting of the computer or of another program. |
| `title` | Yes | text, at most 60 characters | What it is, such as `Acme 2.1 or later`. |
| `why` | Yes | text, at most 500 characters | What it is for, and what happens without it. |
| `how` | Yes | text, at most 500 characters | What the person does. It says so if the command asks for a password. |
| `command` |  | text, at most 300 characters | One line that does it. Shown to copy, and never run by Operator. |
| `link` |  | address, `https://` only | The official page about it. |
| `undo` | Yes | text, at most 500 characters | How to go back, and what stays behind. It says so if there is no known way. |
| `undoCommand` |  | text, at most 300 characters | One line that undoes it. |
| `optional` |  | `true` | Set it when the plugin works without this, and shows less. Otherwise leave it out. |

<!-- /fields -->

## The code

`index.ts` has a default export of type `PluginModule`, from `core/contract`. It has one method, `activate(ctx)`, which gives back a promise of a `PluginRuntime`. It runs once each time the plugin starts. Everything that goes in or out is plain JSON data.

### What `activate` gets

| | What it is |
|---|---|
| `ctx.dataDir` | A folder of the plugin's own, already there. The only place where it may write |
| `ctx.settings(platformId)` | The values of that platform's settings, by `key`, with defaults filled in. One that isn't set and has no default is missing. `~` in a folder is already the home folder. Saving a setting starts the plugin again, so read them once |
| `ctx.log(level, message)` | Adds a line to the log on the plugin's page. The level is `info`, `warn` or `error`. Never put a prompt in it. A line is cut at 1,000 characters, and the last 200 lines are kept until Operator closes |
| `ctx.unreadable(platformId, count)` | Says how many sessions the latest scan had to skip. Call it on every scan, with 0 when all is well |

### What `activate` gives back

| | What it is |
|---|---|
| `agents` | `{ '<agent id>': { ... } }`, with [the methods](#the-methods-of-an-agent) of the agent. `{}` if it has no skills, or nobody knows where they are |
| `platforms` | `{ '<platform id>': { ... } }`, with [the methods](#the-methods-of-a-platform) of each platform in the manifest |
| `dispose()` | Optional. Called before the plugin is stopped, with 1 second to finish |

### The methods of a platform

`detect` is always needed, and so is `scan` or `annotate`. The others are optional, and Operator offers what is there. Each gives back a promise. `scan` and `annotate` have 60 seconds and the rest 10. A plugin that takes longer is stopped and started again.

Any of them may throw. The error's message then shows to the person, so write it for them, without a prompt in it.

### `detect()`

Whether the agent is on this computer. Asked at the start and after every scan.

Gives back `{ available, reason?, problem? }`. While it isn't available, `reason` says why, and `problem` is [one of these](#problems) if one fits. Available **with** a `reason` means that only what it saw earlier shows, and why: PLUGINS then says OFFLINE.

### `scan()`

For a platform that has sessions of its own. Gives back a list with a [SessionRecord](#sessionrecord) for each. A record that isn't valid is left out and counted as unreadable, and the log says what was wrong. Called every 10 seconds while a window of Operator is visible, and never twice at once.

### `annotate(nativeIds)`

For a platform that knows more about sessions which another platform of the same agent found. It gets their ids, and gives back an object with a [SessionAnnotation](#sessionannotation) for each id it knows. Called after the agent's scans.

### `detail(nativeId)`

Everything about one session, as a [SessionDetail](#sessiondetail), or `null` for an id it doesn't know. Called when the person opens it.

### `revealRoots(nativeId)`

The folders that "show in folder" may open for this session, as a list of full paths: usually its `cwd`. Files outside them are refused. An empty list for an id it doesn't know.

### `archive(nativeId)`

Not for new plugins: Operator only reads for now, and no screen calls it. It gives back `{ ok: true }` or `{ ok: false, error }`.

### `remove(nativeId)`

The same as `archive`.

### The methods of an agent

The first two are for its skills, and an agent without skills has neither: its manifest says `noSkills`. They go together. `skillsFrom(find)` from `core/skill-folders.ts` makes both, for an agent whose skills are folders with a `SKILL.md`: the plugin only says which folders hold them. They work even if none of the agent's platforms found anything.

#### `listSkills(projectDirs)`

Every skill that the agent would load by itself, as a list of [Skill](#skill): those for every project, and those in the folders it is given, which are full paths where the person has worked. A folder in the list may be gone. It has 60 seconds.

#### `readSkillFile(refId, name)`

The text of one of the `files` of a skill that was listed. `null` for any other name, for a file with `unread`, and for one that leads outside the skill's folder by now.

#### `packageCommand(action, request)`

This and the three after it are for what people install for the agent with the agent's own program, such as its plugins. They go together, and `packages` in the manifest says what the agent calls them. The core says "packages", because "plugin" already means something here.

It gives a list of [PackageStep](#packagestep), from 1 to 5, and runs none of them. Operator shows them, runs them in order without a shell, and stops at the first that doesn't end with 0. Each `program` has to be in `access.runs`. Never add an option that says yes for the person. Throw an error, in words for the person, when it can't be done.

`request` is a [PackageRequest](#packagerequest). `action` is one of these:

| Action | What it does |
|---|---|
| `open` | Adds `source` in `stagingDir`, and installs nothing |
| `stage` | Installs `name` from there, in `stagingDir` only |
| `install` | Installs `name` from `source` for real, at `scope` |
| `update` | Gets the newest version of the installed `name` |
| `disable` | Switches the installed `name` off at `scope`. Operator does this when an update isn't what the person read |
| `remove` | Removes the installed `name` at `scope` |

#### `listOffers(stagingDir)`

What the opened source has, as a list of [PackageOffer](#packageoffer). It comes from the source's own file, so that nothing has to be installed for it. Throw an error when that file can't be read.

#### `readPackage(stagingDir, name)`

One that was staged, as [PackageContents](#packagecontents), or `null` when it isn't there. Read only inside `stagingDir`, with links followed. `readFolder` in `core/skill-folders.ts` does that.

#### `listPackages(projectDirs)`

Those that are installed, as a list of [InstalledPackage](#installedpackage): those for every project, and those in the folders it is given. It has 60 seconds. `hash` has to be the same as `readPackage` gives for the same files: Operator compares the two after installing.

### Problems

`problem` in the answer of `detect`, or the first argument of a `PlatformError` thrown from `scan` or `annotate`. Each has its own words in PLUGINS, which come before your `reason`.

| Problem | When | What the person is offered |
|---|---|---|
| `not-installed` | Nothing of it was found. Say where you looked | WHAT IT NEEDS, which leads to its requirements, and CHECK AGAIN |
| `no-data` | Its folder is there, with nothing recorded in it | To start a session |
| `needs-setup` | Something has to be set first. Only your `reason` shows, so say what | SETTINGS, if the platform has any |
| `unreadable` | Its data has a form that the plugin doesn't know | A check for a newer Operator, and a way to report it |

```ts
throw new PlatformError('unreadable', 'None of its files could be read.')
```

An OFFLINE platform offers WHAT TO DO, if the plugin lists an `environment` or `system` requirement.

When `scan` throws, the sessions it found before stay, marked STALE.

## The data

Times are ISO 8601 with a zone, such as `2027-01-01T10:00:00.000Z`. Leave an optional field out when the agent doesn't record it. Never fill in a guess or a 0.

### SessionRecord

One session, as `scan` gives it back.

<!-- fields: SessionRecord -->
<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->

| Field | Needed | What goes in it | What it is |
|---|---|---|---|
| `nativeId` | Yes | text | The agent's own id for the session. Letters, digits, `.`, `_` and `-`, at most 200, and not `.` or `..`. It stays the same for as long as the session exists, because the person's tags and notes hang on it. |
| `title` |  | text | The title the agent gave it. Without one, the first line of `lastPrompt` shows. |
| `cwd` |  | text | The full path of the folder it works in. |
| `repository` |  | text | The repository it works in, such as `owner/name`. |
| `branch` |  | text | The git branch. |
| `createdAt` | Yes | time, in ISO 8601 | When it began. |
| `updatedAt` | Yes | time, in ISO 8601 | When something last happened in it. |
| `status` | Yes | `running`, `idle`, `ended` or `unknown` | `running` needs evidence, such as a live process. `idle` is open or recently used, and not at work. `unknown` is for when nothing tells. |
| `where` |  | `terminal`, `desktop`, `editor`, `cloud` or `server` | Where it runs. `editor` is inside one, such as VS Code, and `server` works with no window of its own. Without it, the rain shows a question mark. |
| `turn` |  | `working`, `waiting` or `ready` | Whose turn it is, for a session that is open. `waiting` can't go on without the person, because of a question or a permission, and sends the white rabbit through it. `ready` has finished its turn. Leave it out when the agent doesn't say. |
| `doing` |  | `reading`, `editing`, `running`, `thinking`, `helpers` or `tool` | What it is doing now. `running` is a command, `helpers` is waiting for its subagents, and `tool` is any other tool. It shows only while the session works. |
| `kind` | Yes | `coding`, `research`, `review` or `chat` | What the work is. `chat` is for a model that isn't coding. |
| `lastPrompt` |  | text | The last thing the person asked. Cut it at about 2,000 characters, because the whole list travels to the window. The detail has it in full. |
| `promptCount` | Yes | whole number | How many times the person asked something. 0 if it isn't recorded. |
| `toolsUsed` | Yes | list of text | The name of each tool it used, once. |
| `agentTypes` | Yes | list of text | The type of each subagent it used, once. |
| `models` | Yes | list of text | The name of each model it used, once. |
| `agentVersion` |  | text | The version of the agent. |
| `context` |  | object | How full the model's context got. |
| `context.peak` | Yes | number | The most tokens it held at once. |
| `context.initial` |  | number | The tokens it began with. |
| `context.window` |  | number | The most the model can hold. |
| `context.estimated` | Yes | true or false | Whether `window` is a guess. The screens then put ~ in front. |
| `contextMissing` |  | `pruned` or `not-recorded` | Why there is no `context`: the agent deleted it, or never recorded it. |
| `usage` |  | [Usage](#usage) | Totals for the whole session so far. |
| `daily` |  | list of [DayOfTokens](#dayoftokens) or [RoughDayOfTokens](#roughdayoftokens) | The tokens of each day, for TOKENS and ACTIVITY. |
| `threads` |  | list of [Thread](#thread) | What goes on inside it. Each is a button under the rain when a person points at the session. |
| `badges` |  | list of text, at most 12 characters | Where it ran, such as `CLI`, `DESKTOP` or `VS CODE`, and anything else worth a tag: upper case, at most 12 characters each. The agent's name is shown already. |
| `continueCommand` |  | text | The line to type in a terminal to carry on with it. Only ever copied. Leave it out if any part of it can't be pasted safely. |

<!-- /fields -->

### Thread

<!-- fields: Thread -->
<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->

| Field | Needed | What goes in it | What it is |
|---|---|---|---|
| `id` | Yes | text, at most 200 characters | Used once in the session. A subagent's is its `agentId` in the detail, so that its button can lead there. |
| `kind` | Yes | `tools`, `files`, `subagent` or `skill` | What it is. Use one `tools` and one `files` for the whole session, and one entry for each subagent and skill. |
| `label` | Yes | text | What its button says. |
| `running` | Yes | true or false | Whether it is at work now. |
| `count` |  | whole number | How many calls, files or uses. |
| `lastAt` |  | time, in ISO 8601 | When it last did something. Without it, and when it isn't running, it counts as long ago. |

<!-- /fields -->

### Usage

Give it only if the agent records the tokens of the whole session. A kind of cache that the agent doesn't have is 0. If it has one and doesn't say how much it used, leave `usage` out and give `daily` alone.

<!-- fields: Usage -->
<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->

| Field | Needed | What goes in it | What it is |
|---|---|---|---|
| `totalCostUSD` |  | number | What it cost, in US dollars, only if the agent says so. |
| `apiDurationMs` |  | number | How long the model took altogether, in milliseconds. |
| `linesAdded` |  | whole number | Lines of code added. |
| `linesRemoved` |  | whole number | Lines of code removed. |
| `inputTokens` | Yes | number | Tokens read for the first time, without the cached ones. |
| `outputTokens` | Yes | number | Tokens written. |
| `cacheReadTokens` | Yes | number | Tokens read from a cache. |
| `cacheCreationTokens` | Yes | number | Tokens saved to a cache. |
| `byModel` | Yes | list of object | The same tokens, for each model. |
| `byModel[].model` | Yes | text | The model's name. |
| `byModel[].costUSD` |  | number | What this model cost, in US dollars. |
| `byModel[].inputTokens` | Yes | number | Tokens read for the first time, without the cached ones. |
| `byModel[].outputTokens` | Yes | number | Tokens written. |
| `byModel[].cacheReadTokens` | Yes | number | Tokens read from a cache. |
| `byModel[].cacheCreationTokens` | Yes | number | Tokens saved to a cache. |

<!-- /fields -->

### DayOfTokens

<!-- fields: DayOfTokens -->
<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->

| Field | Needed | What goes in it | What it is |
|---|---|---|---|
| `date` | Yes | date, as `YYYY-MM-DD` | The day where the person is, not in UTC. |
| `inputTokens` | Yes | number | Every token the model read that day, the cached ones too. `inputTokens` in Usage leaves those out. |
| `outputTokens` | Yes | number | Tokens the model wrote that day. |

<!-- /fields -->

### RoughDayOfTokens

<!-- fields: RoughDayOfTokens -->
<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->

| Field | Needed | What goes in it | What it is |
|---|---|---|---|
| `date` | Yes | date, as `YYYY-MM-DD` | The day where the person is, not in UTC. |
| `totalTokens` | Yes | number | A rough count, when nothing says which were read and which were written. |
| `estimated` | Yes | `true` | Says that it is rough. The screens put ~ in front. |

<!-- /fields -->

### SessionAnnotation

<!-- fields: SessionAnnotation -->
<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->

| Field | Needed | What goes in it | What it is |
|---|---|---|---|
| `title` |  | text | Used only if the session has no title. |
| `badges` |  | list of text, at most 12 characters | Added to the session's own. |
| `where` |  | `terminal`, `desktop`, `editor`, `cloud` or `server` | Where it runs, if the session itself doesn't say. |

<!-- /fields -->

### SessionDetail

<!-- fields: SessionDetail -->
<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->

| Field | Needed | What goes in it | What it is |
|---|---|---|---|
| `userMessages` | Yes | list of object | Everything the person asked, oldest first. |
| `userMessages[].content` | Yes | text | What the person wrote, in full. |
| `userMessages[].model` |  | text | The model it went to. |
| `userMessages[].timestamp` |  | text | When, in ISO 8601. |
| `tokenHistory` | Yes | list of object | How full the context was over time, oldest first. Empty if it isn't recorded. |
| `tokenHistory[].timestamp` | Yes | text | When, in ISO 8601. |
| `tokenHistory[].tokens` | Yes | number | The tokens in the context then. |
| `tokenHistory[].utilisation` | Yes | number | The percentage of the context window in use. |
| `compactions` | Yes | list of object | Each time the conversation was shortened to make room. |
| `compactions[].timestamp` | Yes | text | When, in ISO 8601. |
| `compactions[].triggerUtilisation` | Yes | number | The percentage in use when it happened. |
| `compactions[].forced` | Yes | true or false | Whether the person asked for it. |
| `compactions[].messagesReplaced` |  | whole number | How many messages it replaced. |
| `compactions[].newMessages` |  | whole number | How many it put in their place. |
| `compactions[].tokensSaved` |  | number | How many tokens it freed. |
| `compactions[].summary` |  | text | The summary it wrote. No screen shows it yet. |
| `compactions[].checkpointContent` |  | text | The checkpoint it saved. No screen shows it yet. |
| `filesModified` | Yes | list of text | Each file it changed: a full path, or one from `cwd`. |
| `contextCost` |  | object | What fills the context before the person has asked anything. No screen shows it yet. |
| `contextCost.items` | Yes | list of object | Each thing that is loaded into every session. |
| `contextCost.items[].label` | Yes | text | What it is. |
| `contextCost.items[].path` |  | text | Its file. |
| `contextCost.items[].tokens` | Yes | number | What it takes. |
| `contextCost.totalTokens` | Yes | number | What they take together. |
| `subagents` |  | list of object | The subagents it started. |
| `subagents[].agentId` | Yes | text | Its id, used once in the session. |
| `subagents[].type` | Yes | text | What kind of subagent it is. |
| `subagents[].description` |  | text | What it was asked to do. |
| `subagents[].model` |  | text | The model it used. |
| `subagents[].peakTokens` | Yes | number | The most tokens it held at once. |
| `subagents[].outputTokens` | Yes | number | The tokens it wrote. |
| `subagents[].toolCalls` | Yes | whole number | How many times it used a tool. |
| `subagents[].costUSD` |  | number | What it cost, in US dollars. |

<!-- /fields -->

### Skill

A folder with instructions for an agent, and the files that belong to it.

<!-- fields: Skill -->
<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->

| Field | Needed | What goes in it | What it is |
|---|---|---|---|
| `refId` | Yes | text | What Operator calls it when it asks for a file. It stays the same while the skill stays where it is, and is never a path. |
| `folderId` | Yes | text | Stands for the real folder, with links followed. Two agents that use one folder give the same, so the skill shows once. |
| `name` | Yes | text, at most 200 characters | The skill's name: from its `SKILL.md`, or else its folder's. |
| `description` | Yes | text, at most 2000 characters | What it says it is for. Empty if it doesn't say. |
| `scope` | Yes | `user`, `synced`, `project`, `plugin` or `managed` | Where it comes from: the person's own, their account with the agent, a project, a plugin of the agent, or their organisation. |
| `projectDir` |  | text | The full path of the project, if it only works in one. |
| `pluginName` |  | text, at most 200 characters | The agent's plugin that brought it, for the scope `plugin`. |
| `folder` | Yes | text | The full path of its folder, as the agent finds it. Only shown to the person. |
| `files` | Yes | list of [SkillFile](#skillfile) (at most 200 of them) | Its files, at most 200. |
| `estimatedTokens` | Yes | whole number | About how many tokens its `SKILL.md` takes. |
| `modifiedAt` | Yes | time, in ISO 8601 | When the newest of its files last changed. |
| `hash` | Yes | text, at most 100 characters | A hash of every file's name and contents, which changes when any of them does. Empty for a skill that is too large to read whole. |
| `removable` | Yes | true or false | Whether it is the person's to remove. True only for the scopes `user` and `project`. |
| `notLoaded` |  | text, at most 300 characters | Why the agent passes over this skill although it is there, in one sentence. Leave it out when you aren't sure. |

<!-- /fields -->

### SkillFile

One file of a skill.

<!-- fields: SkillFile -->
<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->

| Field | Needed | What goes in it | What it is |
|---|---|---|---|
| `name` | Yes | text, at most 1000 characters | Its path inside the skill's folder, always with `/`. `SKILL.md` comes first. |
| `size` | Yes | whole number | Its size in bytes. |
| `unread` |  | `binary`, `outside`, `no-access`, `history` or `too-large` | Why its text isn't shown: it isn't text, it is a link that leads out of the skill's folder, it can't be read, it is where git keeps its history, or it is too large. |

<!-- /fields -->

### PackageRequest

What `packageCommand` is asked for. Operator fills it in.

<!-- fields: PackageRequest -->
<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->

| Field | Needed | What goes in it | What it is |
|---|---|---|---|
| `source` | Yes | text, at most 2000 characters | Where it comes from: `owner/repo`, an https address or the full path of a folder, or else what `listPackages` said. Empty for `disable` and `remove`. |
| `name` | Yes | text, at most 200 characters | The name of an offer, or for `update`, `disable` and `remove` the `id` of an installed one. Empty for `open`. |
| `scope` | Yes | `user` or `project` | For every project, or only for the one in `projectDir`. |
| `projectDir` |  | text | The full path of the project's folder. |
| `stagingDir` |  | text | A folder of Operator's own, where the agent mustn't look by itself. There for `open`, `stage` and `install`. The first two change nothing outside it. |
| `deleteData` |  | true or false | For `remove`: the person also wants what the package saved to go. Without it, that stays. |

<!-- /fields -->

### PackageStep

One command, which Operator shows and then runs.

<!-- fields: PackageStep -->
<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->

| Field | Needed | What goes in it | What it is |
|---|---|---|---|
| `program` | Yes | text | The program's name, without a path. It has to be in `access.runs` of the manifest. |
| `args` | Yes | list of text, at most 4000 characters (at most 50 of them) | Its arguments, one by one. No shell reads them. |
| `env` |  | object | Variables to set for it. |
| `cwd` |  | text | The folder to run it in, as a full path. Without it, the staging folder, or the person's home folder. |

<!-- /fields -->

### PackageOffer

One package that a source has.

<!-- fields: PackageOffer -->
<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->

| Field | Needed | What goes in it | What it is |
|---|---|---|---|
| `name` | Yes | text, at most 200 characters | What `packageCommand` takes as its `name`. |
| `description` | Yes | text, at most 2000 characters | What it says it is for. Empty if it doesn't say. |
| `runsOnInstall` |  | text, at most 4000 characters | The command that the agent would run to install it. Operator shows it, and never installs such a package. |

<!-- /fields -->

### PackageContents

A staged package, whole, so that it can be read before it is installed.

<!-- fields: PackageContents -->
<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->

| Field | Needed | What goes in it | What it is |
|---|---|---|---|
| `name` | Yes | text, at most 200 characters | Its name, as in the offer. |
| `version` |  | text, at most 200 characters | The version by which the agent notices an update. |
| `description` | Yes | text, at most 2000 characters | What it says it is for. Empty if it doesn't say. |
| `files` | Yes | list of object (at most 1500 of them) | Everything in it. What its source adds to it counts as a file too. |
| `files[].name` | Yes | text, at most 1000 characters | Its path inside the skill's folder, always with `/`. `SKILL.md` comes first. |
| `files[].size` | Yes | whole number | Its size in bytes. |
| `files[].unread` |  | `binary`, `outside`, `no-access`, `history` or `too-large` | Why its text isn't shown: it isn't text, it is a link that leads out of the skill's folder, it can't be read, it is where git keeps its history, or it is too large. |
| `files[].text` | Yes | text or null | Its text. Null when `unread` says why not. |
| `hash` | Yes | text, at most 100 characters | A hash of all of it, made in the same way as for an installed one. Empty for one that is too large to read whole, which Operator doesn't install. |
| `runs` | Yes | list of [PackageRun](#packagerun) (at most 2000 of them) | Everything in it that can run. |
| `parts` | Yes | list of [PackagePart](#packagepart) (at most 2000 of them) | Its skills, commands and agents. |
| `brings` | Yes | list of text, at most 300 characters (at most 200 of them) | Other packages that the agent installs with it. Operator doesn't install one that has any. |
| `downloads` |  | text, at most 500 characters | What else the agent fetches for it, which isn't among the files, in one sentence. |
| `live` |  | `true` | Set it when the agent goes on reading it from the folder that it came from, so that a later change there counts at once. |
| `updatesItself` | Yes | true or false | Whether the agent updates it without asking. |

<!-- /fields -->

### PackageRun

One thing in a package that can run.

<!-- fields: PackageRun -->
<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->

| Field | Needed | What goes in it | What it is |
|---|---|---|---|
| `kind` | Yes | `hook`, `monitor`, `mod`, `mcp`, `lsp`, `program` or `workflow` | What makes it run: an event, the start of a session, the agent's own process, a server for tools, a server for a programming language, the agent by its name, or a workflow. |
| `name` | Yes | text, at most 300 characters | When it runs or what it is called, such as `PostToolUse, Write`. |
| `command` | Yes | text, at most 8000 characters | What runs: the command with its arguments, the address that is called, or the file. |
| `file` | Yes | text, at most 1000 characters | The one of `files` that says so. |

<!-- /fields -->

### PackagePart

A skill, a command or an agent in a package.

<!-- fields: PackagePart -->
<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->

| Field | Needed | What goes in it | What it is |
|---|---|---|---|
| `kind` | Yes | `skill`, `command` or `agent` | What it is to the agent. |
| `name` | Yes | text, at most 300 characters | Its name. |
| `file` | Yes | text, at most 1000 characters | The one of `files` that holds it. |

<!-- /fields -->

### InstalledPackage

One that is installed.

<!-- fields: InstalledPackage -->
<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->

| Field | Needed | What goes in it | What it is |
|---|---|---|---|
| `id` | Yes | text, at most 300 characters | What `packageCommand` takes as its `name`. |
| `name` | Yes | text, at most 200 characters | Its name. |
| `version` |  | text, at most 200 characters | Its version. |
| `scope` | Yes | `user`, `project` or `other` | For every project, or for one. `other` is one that Operator only shows, such as an organisation's. |
| `projectDir` |  | text | The full path of the project, if it only works in one. |
| `enabled` | Yes | true or false | Whether it is switched on. |
| `source` |  | text, at most 2000 characters | What `packageCommand` takes as its `source` to get it again. Leave it out when that isn't known, and then Operator can't look for updates. |
| `hash` | Yes | text, at most 100 characters | The same hash as in PackageContents. |
| `live` |  | `true` | The same as in PackageContents. |
| `updatesItself` | Yes | true or false | The same as in PackageContents. |

<!-- /fields -->
