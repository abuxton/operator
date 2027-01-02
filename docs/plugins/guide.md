# Write a plugin

A plugin teaches Operator to watch one more agent. This guide goes from an empty folder to a pull request, and assumes that you have [Operator running](../../CONTRIBUTING.md#run-it). The [reference](reference.md) has every field and every method.

It is for plugins that become part of this repository. Operator can't load others yet.

## How it fits together

- An **agent** is who does the work, such as Acme. It has a name, a letter and a colour.
- A **platform** is one place where that agent runs: its terminal program, its desktop app. It finds the sessions.
- A **plugin** is a folder in `plugins/` with one agent and its platforms. It runs in a process of its own, so a mistake in it can't stop Operator.

Operator finds the folder by itself: there is no list to add it to. Every 10 seconds, while its window is visible, it asks each platform for its sessions. It draws them, merges them and keeps the person's notes. A plugin has no screens.

Nothing outside `plugins/` may name an agent. If your plugin seems to need a change elsewhere, other than [those below](#7-the-few-things-outside-your-folder), stop and open an issue: then the contract is missing something.

## 1. Find out what the agent records

Do this before you write any code. It decides what the plugin can show, and sometimes that there can't be one.

Use the agent for a few minutes with invented questions. Then look for what it left behind: a folder in your home folder such as `~/.acme`, or in `~/Library/Application Support` on a Mac. Read its documentation and, if it is open, its source. Answer these:

| Question | Why it matters |
|---|---|
| Where does it keep its sessions, and can that place be moved with a variable or a setting? | The `dataDir` setting, and `access` |
| In what form: a file for each session, lines added to a log, a database? | How you read it, and what a half-written file looks like |
| Does each session have an id that never changes? | `nativeId`. The person's tags and notes hang on it. If it can hold a space or another character that isn't allowed there, use a hash of it |
| When did it begin, and when did something last happen? | `createdAt` and `updatedAt`, which every session needs. If it records neither, see [below](#an-agent-that-records-no-times) |
| Is there evidence that it is running now, such as a live process id or a lock file? | `status`. Without evidence it is `unknown` |
| Does it record prompts, models, tools, tokens, context? By day? | The optional fields. Leave out what it doesn't record |
| Does it delete old sessions? | What the person may miss |
| How does a person carry on with a session in a terminal? | `continueCommand` |
| What changes between its versions? | What to do with data you don't know |

Write down what it does **not** record. That becomes the plugin's `limits`.

If the agent keeps no record but runs in a terminal, it can still be [seen while it is open](#an-agent-that-keeps-no-record). If there is nothing at all, say so in `plugins/support.json` with the status `cannot`, the reason and the day you checked. That is a useful pull request too.

Operator doesn't ask people to turn on logging that saves their prompts. If that is the only way, open an issue first.

## 2. Copy the template

[`examples/plugin-template`](../../examples/plugin-template/) is a small plugin that works, for an agent that doesn't exist. It reads one file for each session, and passes every check.

1. Choose an id: lower-case letters, digits and dashes, such as `acme`, which stands for yours from here on. The checks look for it as a word in the rest of the code, so an ordinary word can clash. `cursor`, for one, is in the stylesheets, and `acme` itself is in other tests. Then `npm test` fails at "names no agent outside plugins/", and a longer id such as `cursor-agent` solves it.
2. Copy the folder, and keep the id as its name: `cp -R examples/plugin-template plugins/acme`.
3. In the copy, replace `plugin-template` with your id, `PLUGIN_TEMPLATE_HOME` with the agent's own variable, and `Template agent` with its name. Rename `template.test.ts` to match.
4. Run `npm run docs:plugins`, then `npx vitest run plugins/acme`. Everything passes, because only names have changed.

From here on, change one thing at a time and keep it passing.

| File | What it is |
|---|---|
| `operator.plugin.json` | The facts, for Operator |
| `README.md` | The explanation, for people |
| `index.ts` | The entry: reads the settings, makes the platforms and says where the agent's skills are |
| `cli.ts` | One platform: `detect`, `scan` and the rest |
| `parse.ts` | Turns one of the agent's files into data |
| `__fixtures__/` | Invented sessions in the agent's own form |
| `template.test.ts` | The tests |

Only the first three names are fixed. Other plugins are good examples of harder cases: [Claude](../../plugins/claude/) has two platforms, one of which only adds to the other's sessions. [Copilot](../../plugins/copilot/) combines several files and very large logs. [Ollama](../../plugins/ollama/) watches running programs and a local server. Don't import from another plugin, because `lint` refuses it. Copy the few lines you need.

## 3. The facts: `operator.plugin.json`

The [reference](reference.md#manifest) explains each field. `"main"` is `index.js`, the built file, although you write `index.ts`. These need some thought:

**`sigil`** is the one character that stands for the agent in lists and at the head of its columns in the rain. It has to be unused. See which are taken with `grep -rhoE '"sigil": "[^"]+"' plugins`.

**`icon`** is optional: one SVG path in a box of 24 by 24, drawn as lines. Draw it yourself, and don't use a company's logo. Without it, the letter shows even for people who chose icons.

**`requires`** says what the person has to install or change. Put it on the agent if it counts for every platform, or else on the platform. A platform that needs nothing of its own has an empty list, which shows that you thought about it. There are three kinds:

- `install`: a program.
- `environment`: a variable they have to set.
- `system`: a setting of the computer or of another program, such as a server that has to run.

Each says **why**, and what happens without it; **how**, with a command to copy if there is one; and how to **undo** it, with what stays behind. If nobody knows a way back, `undo` says that. Operator never runs these commands. Try each one, its undo as well, and say in the pull request which ones you couldn't try. A command with `sudo` needs a `how` that says it asks for a password.

**`limits`** says what the person can't see here, and why. One short sentence each, in their words: "Prompts and tokens don't show, because Acme keeps no record of them." A platform with limits is labelled LIMITED, and that is fine. Hiding one isn't.

**`name`** of a platform also stands alone in the [list of agents](../supported-agents.md), so put the agent's name in it: `Acme in a terminal`, not `Terminal`.

**`os`** names systems, not their versions. If it needs a certain version, or a certain kind of computer, that is a requirement of the kind `install`. On a system that isn't listed the platform never starts, so you can't see it work there.

**`settings`** are for what differs between computers. Nearly every plugin needs one, the data folder. Say in `help` what happens when it is empty. Each gets a control in PLUGINS, and saving one starts the plugin again.

**`access`** lists every folder it reads, everything it writes outside its own data folder, every address it talks to, and the variables a person may set. People decide by this list whether to trust the plugin, so check it against the code at the end. A variable that is only for tests stays out.

## 4. The explanation: `README.md`

It starts with `# ` and the plugin's `name`, then one paragraph. After that come these four headings, in this order, and no others at their level:

| Heading | What it answers |
|---|---|
| `What you see` | What shows, and what words like RUNNING and IDLE mean for this agent |
| `How it works` | Where the data comes from, in a few sentences |
| `Your data` | What is read, what Operator keeps, what leaves the computer, and where prompts go |
| `If something is wrong` | The likely problems, each with what to do |

Under `How it works`, keep the two lines `<!-- facts -->` and `<!-- /facts -->`. `npm run docs:plugins` fills in what is between them from the JSON, so don't repeat those facts by hand and don't edit that part. There is no HTML and there are no pictures, and the whole is at most 100 KB. In the app, only `https://` links can be followed. Any other shows as plain text.

Write for someone who uses the agent and has never seen its files.

## 5. The code

### The entry

`index.ts` has a default export with `activate`. Read the settings there, and give back an object with a runtime for each platform in the manifest:

```ts
const acme: PluginModule = {
  async activate(ctx) {
    const { dataDir } = ctx.settings('acme/cli')
    // ...
    return { agents: { acme: {} }, platforms: { 'acme/cli': createCli({ dir, log: ctx.log }) } }
  },
}
export default acme
```

Look for the data folder in this order: the setting, the agent's own variable, the usual place. An app opened from the Dock doesn't see variables from a shell, so the setting has to win.

The setting tells Operator where to look, and not the agent. If the agent wouldn't find its sessions there by itself, put its variable in `continueCommand`, as Claude's plugin does. If it has none, leave the command out for any folder but the usual one.

If the plugin looks at more than files, such as the running programs, let the tests replace that: export a function that makes the plugin, `createAcme(system = { ... })`, and have `export default createAcme()` under it. [`plugins/ollama/index.ts`](../../plugins/ollama/index.ts) does this.

Types and helpers come from `core/`. Node's own modules and the libraries in `package.json` are there too. Electron isn't.

### `detect`: is it here?

Operator asks this at the start and after every scan, so it has to be quick. Look whether the folder is there. Don't read it all.

| What you find | What to give back |
|---|---|
| Its data is there | `{ available: true }` |
| Nothing of it is there | `available: false`, problem `not-installed` |
| Its folder is there, with nothing recorded in it | `available: false`, problem `no-data` |
| The person has to set something first | `available: false`, problem `needs-setup`, and a `reason` that says what |
| Something else, such as no permission to read | `available: false` and a `reason`, without a problem |
| It can't be reached now, but earlier sessions are still worth showing | `available: true` **and** a `reason` |

The last one shows as OFFLINE. Use it when what the plugin saw before is still true, as with a server that has been switched off. If there is nothing from before, it isn't available. Once a platform has worked, Operator itself keeps its sessions in sight until it restarts, and shows your `reason` beside them.

Each problem has words and a next step of its own in PLUGINS. Your `reason` comes after those words, so for `not-installed` say where you looked: `It looked in /home/dev/.acme`. You don't need to check the system: `os` in the manifest does that.

### `scan`: the sessions

Give back every session, each as a [SessionRecord](reference.md#sessionrecord). Operator compares it with the last answer, so you don't report changes.

- **Read only.** Never write to the agent's folder, lock a file in it or start the agent. What you have to remember goes in `ctx.dataDir`.
- **Read only what changed.** A scan runs every 10 seconds, and there can be thousands of sessions. Keep what you made of each file, with its size and time, as the template does.
- **Expect big files.** Go through them line by line, if the form allows it. `core/session-files.ts` has `forEachLine` for that, `FileCache` to read a file again only when it changed, and more that most agents with session files need. A running session's file is written to all the time, and can be hundreds of megabytes: `GrowingFiles` in `core/growing-files.ts` reads only what is new in it. After 60 seconds Operator stops the plugin and starts it again.
- **Expect half a file.** The agent may be writing it at this moment. Skip a broken last line. If the whole file is one piece of JSON, keep what you made of it before until it can be read again.
- **Expect newer versions.** Check what you read, with `zod` for example. Ignore fields and lines you don't know.
- **Give the same answer twice.** If nothing changed, nothing in the record may either. Don't put the current time in one.
- **Don't guess.** Leave out what isn't recorded. `contextMissing` says why there is no context. If nothing tells whether it runs, its status is `unknown`, and a limit says so.
- **Cut `lastPrompt`** at about 2,000 characters.

When some sessions can't be read, leave them out and call `ctx.unreadable(platformId, count)` on every scan, with 0 when all is well. PLUGINS shows the number. When none can, or the data has a form you don't know, throw `new PlatformError('unreadable', why)`. The sessions from before then stay, marked STALE, and PLUGINS offers an update check.

Never answer a failure with an empty list. That says that the sessions are gone. An error's message shows to the person, so catch the system's own and say it in words.

#### An agent that records no times

Use the time its file last changed as `updatedAt`. For `createdAt`, take the earlier of when the file was made and when it last changed. An agent that writes the whole file again can make it look new each time, so keep the earliest time you saw in `ctx.dataDir`. Say in `limits` what is missing. [`plugins/apple/fm.ts`](../../plugins/apple/fm.ts) does this.

### Where it runs, whose turn it is and what it is doing

`where`, `turn` and `doing` are the marks on top of a session's columns in the rain. Give only what the agent records: without one, Operator shows a question mark. `turn` is only for an open session. `waiting` means that it can't go on without an answer or a permission from the person, and it sends the white rabbit through that session. One that has only finished its turn is `ready`. `doing` shows only while it is working.

### `detail`: one session in full

Operator asks when a person opens a session. Give back a [SessionDetail](reference.md#sessiondetail), or `null` for an id you don't know. Lists that the agent doesn't record are empty.

The id comes from the window, so check it before you put it in a path.

### Carry on with a session

`continueCommand` is one line for a terminal. The person copies it, and Operator never runs it. A session's name can come from anywhere, so a bad one must not be able to run something. Allow only letters, digits, `.`, `_` and `-`, not starting with `-`. Quote folders. If that isn't possible, leave the command out.

### Skills

Some agents load skills: folders with a `SKILL.md` that tells them how to do something. Find out in the agent's documentation which folders it looks in, for every project and in a project. Then name them in the order that counts, and `core/skill-folders.ts` does the rest:

```ts
agents: {
  acme: skillsFrom(async (projectDirs) => [
    { dir: path.join(dir, 'skills'), scope: 'user' },
    ...(await Promise.all(projectDirs.map(projectFolders))).flat()
      .map((projectDir) => ({ dir: path.join(projectDir, '.acme', 'skills'), scope: 'project' as const, projectDir })),
  ]),
},
```

`projectFolders` gives a project's folder and those above it, up to its repository. If the agent looks only in the folder itself, leave it out. `pluginSkills` finds those in the agent's own plugins. List only what the agent would load: not a plugin that is switched off, and nothing that is only on offer.

- **Operator can install skills for it.** Look for the agent in the [list of `npx skills`](https://github.com/vercel-labs/skills/blob/main/docs/agents.md), and give its name as `"skillsId"` in the manifest. If it isn't there but reads `.agents/skills`, use `universal`. Otherwise leave it out. That is all it takes: Operator runs the tool.
- **It has no skills.** Check its documentation, then give the agent `"noSkills": true` in the manifest.
- **You can't find out where they are.** Leave both out. Operator then says that it doesn't know.
- **Only one of its clients loads them.** Leave them out, and say so in that platform's `limits`.
- **It passes over some**, such as the second of one name. List them, and say why in `notLoaded`. Leave that out when you aren't sure.
- **Some are out of reach**, such as those in an account on the web. List what can be found, and say the rest in the `limits` of that platform.

If people also install whole packages for the agent, such as plugins, with a command of its own, Operator can do that for them. Write the four methods from `packageCommand` on in the [reference](reference.md#packagecommandaction-request), name the program in `access.runs`, and give the agent's word for them as `packages`. The plugin only says what to run. Try it first with the agent's data in an empty folder, and look at what it writes: staging must not touch the person's own settings. `plugins/claude/lib/packages.ts` is a real one. Without such a command, leave all of it out.

Each folder it reads goes in `access`. `describeAgentContract` in the test kit has the rules, and the template shows its use. The tests must not see the skills on your own computer either.

### Prompts and the log

A prompt can hold anything: a password, a customer's name. It may be in the record and the detail, because the person sees those. It may **never** be in `ctx.log`, in an error's message or in a file in `ctx.dataDir`. Name the file that went wrong, not what was in it. A title that the agent made from the conversation gives some of it away, so keep that out of `ctx.dataDir` too: a hash of it does as a key. An error from a parser can quote its input, so don't pass it on.

### An agent that keeps no record

`core/` has help for agents that can only be seen while they run, on macOS and Linux:

- `createTerminalChats` in `core/terminal-chats.ts` finds chats among the running programs, and remembers them for 30 days. You write `match`, which says whether a command line is a chat. A command line can hold a prompt, so give back only the title and the model.
- `readProcesses` and `placeOf` in `core/process-watch.ts` list the programs, and say in which folder one runs. Use them when you need something else, such as whether a session in a file is open.
- `createSavedJson` in `core/saved-json.ts` keeps one small file in `ctx.dataDir`.

[`plugins/ollama/cli.ts`](../../plugins/ollama/cli.ts) uses the first. Say in `limits` that a chat is seen only while Operator is open.

## 6. Tests

**Fixtures** are invented sessions in exactly the agent's form. Type them yourself, with names like `/home/dev/project`. Never start from a real one. Include what goes wrong: a half-written line, an unknown kind of line, a session without a title.

**The contract test kit** has the rules that every plugin keeps. Call `describePlatformContract` with your manifest, your module and the ids in your fixtures, as the template does. It checks that each answer is valid, that two scans agree and that unknown ids are refused.

Then test what is particular to your agent. Reviewers look for these:

- A session, field by field, from a fixture.
- A file that changed is read again.
- A damaged file is counted, and the others still show.
- Nothing recorded, and nothing installed, each give their own problem.
- A dangerous name gives no command.
- A prompt never reaches the log or `dataDir`.
- The agent's folder is the same after a scan as before, if your code writes anything at all.

Tests must not see the agent on your own computer. Give the platform its folder as an argument, as the template does, and copy the fixtures to a temporary folder before changing them. Give it the time as well, if the time matters.

Run yours with `npx vitest run plugins/acme`.

## 7. The few things outside your folder

1. **`e2e/app.ts`**: the window tests start the real app, which now has your plugin. Add the variable for its data folder to `noAgents`, with the value `noSessions`, so that they never read someone's own sessions. If the agent has no such variable, read one that is only for tests, such as `OPERATOR_ACME_DIR`, in your `index.ts`, in place of the usual folder.
2. **`e2e/fake-npx/npx.mjs`**, only if the agent has a `skillsId`: add that name and the folder for its skills to `DIRS`. The window tests use this in place of the real tool.
3. **`plugins/support.json`** lists the agents without a plugin. Remove yours if it is there.
4. **Generated pages**: run `npm run docs:plugins` and `npm run docs:agents`. The second adds your plugin to the [list of agents](../supported-agents.md).

If you were allowed a new library, add it to `dependencies` and run `npm run docs:licences` as well.

## 8. See it work

Start Operator with your fixtures in place of your own sessions:

```
ACME_HOME="$PWD/plugins/acme/__fixtures__" npm run dev
```

With a variable that is only for tests, use that one here.

Restart it after adding a folder to `plugins/` or changing the JSON. Changes to the code restart the app by themselves.

- **PLUGINS** lists the agent with its letter and its switch. Under it is each platform with its state and its number of sessions. LIMITED leads to its limits.
- **The plugin's page** opens when you choose the agent's name or DETAILS. Your two files make it, and there is nothing to build. The first paragraph of the document is at the top. Then come Requirements, with the `install` ones for each platform; Changes to your computer, with the `environment` and `system` ones; Settings; Limits; Access; About, which is the rest of the document without the facts; and the log. Read it as someone who has just heard of Operator. Copy each command from there, and try it.
- **SESSIONS** lists the fixtures. Open one. Is everything there true? Its invented folder isn't on your computer, so it says that the folder is gone and offers no command. That is right.
- **RAIN**, the first screen, shows only what happened recently or runs now. Fixtures are usually too old for it. Use the agent for a moment to see it there.

If the agent is missing from PLUGINS, look under Refused at the end of that list, and in the terminal. Both name a refused plugin, with the reason. If a platform says FAILED, the log on its page says why.

Then use the real agent, without the variable. Start a session, and watch it appear within 10 seconds. Close it. Carry on with it from the copied command. Move the agent's folder away for a moment, choose CHECK AGAIN and read what it says. Do the words help?

## 9. Open the pull request

Run [all the checks](../../CONTRIBUTING.md#checks-that-must-pass), then open it into `develop`. Say which version of the agent and which system you used, which commands in `requires` you tried, and what it can't show.

What reviewers look for:

- [ ] It only reads. Everything it touches is in `access`.
- [ ] Nothing is guessed. What is missing is in `limits`.
- [ ] No prompt can reach the log, an error or a saved file.
- [ ] Every change to the computer says why, how and how to undo it.
- [ ] Fixtures and screenshots are invented.
- [ ] Each way it can fail says something a person can act on.
- [ ] A second scan with no changes reads next to nothing.
- [ ] Only its own folder and [the few files above](#7-the-few-things-outside-your-folder) have changed.
