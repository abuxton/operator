# 15: Install, update and remove skills

**Needs:** 14. **Spec:** section 4.9 (installing, updating, removing), 4.4, 4.8, 5.10.

## Outcome

The person can search for a skill, or name one from GitHub, another Git host or a folder, review it and install it for chosen agents, in one project or globally, without leaving Operator. What lands in a project can be maintained without Operator: `skills-lock.json` says where each skill came from. From one skill they can look through all the others in its repository, and install some or all in one go. Skills can be updated and removed. Claude's plugins work the same way, through Claude Code.

## Approach

adam asked for `npx skills` under the hood, at project or global level, with skills in projects that stay maintainable through `skills-lock.json`, Claude's plugins handled the same way, and a security check (2027-01-01). So Operator doesn't fetch or place anything itself. It runs the tool twice: first in a folder of its own, where no agent looks and where the person reviews the result, then in the place they chose. If what was installed isn't what was reviewed, Operator undoes it.

## What the tools do

Tried on 2027-01-01 with `skills` 1.13.1 and Claude Code 2.1.358 on Linux. Check again if the version changes.

| Finding | What it means here |
|---|---|
| `add` replaces a skill of the same name without asking, also one the person wrote | Operator looks first, and refuses |
| `add owner/repo@<commit>` writes that commit into the lock as the `ref` | Never pin it: the skill might then never get an update. Compare afterwards instead |
| `skills-lock.json` and the global lock both keep the commit and a hash. `install` restores only from the project's | Global skills can be updated, but not restored from a list |
| For Claude Code alone, `add` makes a real folder in `.claude/skills`. With Copilot too, the folder is in `.agents/skills` and Claude's is a link to it | Show both paths |
| `remove <name> -a <one agent>` also removed the shared folder that Copilot was using | Never remove for one agent only |
| `--no-telemetry` switches off usage tracking and keeps the security ratings. `DO_NOT_TRACK=1` and `DISABLE_TELEMETRY=1` switch off both | Pass `--no-telemetry`. Respect the variables, and say that they stop the ratings |
| Ratings come only for repositories that GitHub confirms are public. When GitHub's rate limit is reached there are none, with `SKILLS_AUDIT_SKIPPED` on stderr | "Not checked" and "nothing found" must look different |
| With `-y`, a skill with a bad rating is installed after a warning | The decision is in Operator's window |
| `add` takes `--skill` more than once. A name it can't find is `skipped` in the JSON, with an exit code of 1, and the others are installed. `--all` also chooses every agent | Name each chosen skill, never `--all`, and read the result for each one |
| `-a universal` in an empty folder writes `.agents/skills` and `skills-lock.json` there, and nothing in the home folder | That is how to stage |
| `CLAUDE_CONFIG_DIR=<folder> claude plugin install …` puts a plugin and its settings in that folder only | The same for Claude's plugins |
| A plugin installed for a project goes into `.claude/settings.json`. Its marketplace goes into the person's own settings, unless `claude plugin marketplace add --scope project` comes first | Do that first, or colleagues can't install it |
| Claude Code keeps no lock file for a project's plugins. Official marketplaces update by themselves | Say so at review |
| Inside a project, `npx` obeys that project's `.npmrc` and runs its `node_modules/.bin/skills` if there is one | Give it Operator's own folder with `--prefix`, or a project could choose what runs |
| Skills that lie deep in a repository are found only with `--full-depth` when all are asked for. Asked for by name, they are found without it | Pass it when staging. Installing names each skill, so it doesn't need it |
| The tool's own configuration can change whether project or global is the default | Always pass `-p` or `-g` |
| `remove <name>` also deletes a different skill of that name in another agent's folder, one that the person wrote included | Never run it then |
| `skills find` has no JSON output, and sends the words to usage tracking as well | Ask the same public search directly |

Not seen: real ratings and real search results, because skills.sh can't be reached from the container. Their form is from the tool's source. 15.7 checks it.

## Out of scope

Browsing plugin marketplaces. Restoring a whole project from its lock file: Operator shows what is MISSING and the command to copy. Switching skills and plugins on and off. Other agents' plugin systems. Installing Node or Claude Code for the person.

Installing on Windows isn't checked. Jobs 15.1 to 15.3 come as one pull request.

## Job 15.1: Run the tool

**Files:** `electron/tools/{find,run}.ts`, `electron/skills/cli.ts`, `core/skills-cli.ts` and tests, `core/config.ts`, `src/screens/Settings/`

**Build**
- `findProgram(name: string, set?: string): Promise<{ path: string; version: string } | { problem: 'missing' | 'too-old'; found?: string }>`. It looks at the setting, then `PATH`, then the usual folders: `/opt/homebrew/bin`, `/usr/local/bin`, `~/.local/bin`, `~/.volta/bin` and the newest under `~/.nvm/versions/node`. An app opened from the Dock doesn't get a terminal's `PATH`. It never starts a login shell, because that runs the person's own files.
- The setting `npxPath`, empty by default, with a control in SETTINGS. Node 22.20 or later is needed.
- `runTool({ program, args, cwd, env, timeoutMs, signal })`: no shell, arguments as a list, output capped at 5 MB, a time limit, stoppable. Fetching a collection gets 2 minutes, asking the tool for its agents 1 minute, and anything else 3. A helper that outlives its parent can't hold it up. A download that stalls ends after 30 seconds, and npm uses what it has before it asks its registry. These limits came after opening skills hung once on adam's Mac (0.1.2, 2027-01-02). It didn't happen again and the cause isn't known: `abuxton/skills` opened there in under 2 seconds, three times. The limits and TRY AGAIN have only been tried with the stand-in for npx. The program's own folder goes first in the child's `PATH`, since `npx` starts `node` by name. `GIT_TERMINAL_PROMPT=0`, so that Git never waits for a password.
- `SKILLS_VERSION = '1.13.1'` in `core/skills-cli.ts`. Always `npx -y skills@1.13.1`, never the latest, and with `--prefix` on an empty folder of Operator's own, while the working folder stays the project's. Raising it is a pull request that repeats the checks above.
- `skillsCommand(action): { args: string[]; shown: string }` builds each command and the exact text the person sees. `add`, `check`, `update` and `remove` all get `--json --no-telemetry`.
- Zod schemas for each command's JSON. Anything else on stdout is an error with the last lines of stderr, without terminal codes.
- When Node is missing or too old, INSTALL SKILL says what is needed, why, `brew install node` to copy, how to undo it, and CHECK AGAIN (spec section 5.10).

**Tests**
- With a stand-in program: success, an exit code of 1 with JSON, no JSON, too much output, the time limit, and stopping it.
- A source of `--help`, `-g` or `; rm -rf ~` is refused before anything runs. A name must match `/^[a-z0-9][a-z0-9._-]{0,63}$/`.
- A project with its own `.npmrc` and its own `node_modules/.bin/skills`: neither is used.
- `PATH` of `/usr/bin:/bin` still finds `npx` in a usual folder.

**Done when:** tests pass without a network.

## Job 15.2: Stage, and the security check

**Needs:** 15.1. **Files:** `electron/skills/stage.ts`, `core/{skills-cli,skill-review}.ts` and tests

**Build**
- `stage(source): Promise<Staged>` runs `add <source> --skill '*' -a universal -p --full-depth -y` in `<userData>/skill-staging/<random>/`. It reads the result with `core/skill-folders.ts` and gives each skill its files, facts and hash from ticket 14.
- The whole repository is staged once, so every skill in it can be read before anything is installed. One that can't be read is listed with the reason, and doesn't stop the others.
- `sourceLinks(source, commit, skillPath): { repository: string; folder: string } | null` gives the web pages of the repository and of the skill's folder at the staged commit, for GitHub and GitLab. Only `https`. For a folder, another host or an unknown source there is none.
- Sources are `owner/repo`, an `https://` Git or GitHub link, and a folder. A private repository works if the person's own Git can reach it.
- `interface Ratings { state: 'rated' | 'none' | 'not-checked'; why?: string; flagged: boolean; by: { name: string; result: string; summary?: string; link?: string }[] }`, from `security` in the tool's JSON. `not-checked` is for a folder, a private repository, GitHub's limit, and the two variables, each with its own words.
- Words for `none`: "No ratings came back. That says nothing about the skill." Never "safe", whatever a service says: show who said what.
- Before the first use, say what is sent and where: npm gets a request for the tool, the Git host one for the repository, and skills.sh the names of a public repository and its skills.
- Staging folders go when the dialog closes, and all of them at start-up.

**Tests**
- From saved JSON: rated and flagged, rated and clean, none, and each `not-checked`.
- A skill that links outside its folder gets its fact, and the file behind the link isn't read.
- Closing during staging stops the tool and leaves no folder.
- A repository without skills: "No SKILL.md found in owner/repo."

**Done when:** tests pass using a folder as the source and the real tool from a saved package.

## Job 15.3: Install, update and remove

**Needs:** 15.2. **Files:** `core/contract/manifest.ts`, `core/contract/testkit.ts`, `plugins/{claude,copilot,demo}/operator.plugin.json`, `electron/skills/{change,backup}.ts` and tests

**Build**
- An agent's entry in the manifest gets `skillsId`, its name in the tool: `claude-code`, `github-copilot`, and `universal` for Ollama, which the tool doesn't know but which reads `.agents/skills`. It is optional, and that is all a plugin adds. The demo has none, so demo mode can't install real skills. The guide, the reference and the template get it too. An agent without one can't be chosen, and one with `noSkills` isn't offered. Other agents that read the same folder get the skill too, so the screen names them.
- `install`: `add <source> --skill <name> --skill <name> … -a <ids> -y`, with `-p` in the project's folder, or with `-g`. Afterwards compare each skill's hash with the staged one. A skill that differs is taken out again by itself, and the others stay. The result names each skill: installed, undone or failed, and why.
- What is in a target folder already is one of four, and each has its own words: the same skill, an older version of it, a skill of that name from another source, or one that another list keeps track of.
- It refuses when a target folder exists, unless the same skill from the same source, with the same hash, is only being added for another agent: "A skill called x is already there." Nothing is changed.
- `update`: stage the source again, show what changed since the installed version, then `update <name> -y` with `-p` or `-g`, and compare. Local edits are named first, because updating loses them.
- `check`: `check --json`, only when the person presses CHECK FOR UPDATES. It gives UPDATE AVAILABLE, CHANGED LOCALLY and MISSING.
- `remove`: `remove <name> -y`, with `-p` or `-g`, for all agents that use it. A skill that isn't in a lock file goes to the system's bin instead, and for a link only the link goes. When a different skill has the same name in another agent's folder, the tool isn't run. Only the opened skill goes to the bin, and its name leaves the lock file, because the file doesn't say which of the two the tool installed. The page and the dialog say so, with the folder that stays. Neither can be updated while both are there. Only what is `removable`.
- Before each change, `backup` copies the affected folders and the lock file into staging. If the tool fails as a whole, is stopped, or an update differs, they are put back exactly, links included, and anything new is removed.
- Changes run one at a time.

**Tests**
- With the real tool in temporary folders: install for one agent and for two, globally and in a project; `skills-lock.json` has the source and no `ref`.
- The source changes between review and install: everything is as before, lock file included, and the person is told why.
- A person's own skill of that name is untouched.
- Three skills, of which one changes between review and install and one is gone: the first is installed, and no trace of the other two is left, in the folders or the lock file.
- Stopped half-way, and a full disk: everything is as before.
- Removing a linked skill from a lock-free folder leaves what it points to.
- A skill installed for one agent, and the person's own different one of the same name for another: removing the first leaves the second as it was, with a lock entry and without.
- `skillsId` in no file outside `plugins/`; the boundary test still passes.

**Done when:** `npx skills check` in a terminal agrees with what Operator shows.

## Job 15.4: The screens

**Needs:** 15.3. **Files:** `src/screens/Skills/install/*.tsx`, `core/api.ts`, `src/help/about.ts`, `docs/accessibility.md`, `e2e/install-skill.spec.ts`

**Build**
- INSTALL SKILL opens four steps: source, choose, review, where. Review is the detail view from 14.4 on the staged files, with the ratings above the facts.
- Choose is the collection: every skill in the repository, with its description, number of facts and ratings, and REVIEWED, NOT REVIEWED or INSTALLED. Beside it, the chosen skill's review, with MARK REVIEWED and NEXT NOT REVIEWED. A tick for each, SELECT ALL and SELECT NONE. A source with one skill goes straight to its review.
- A found or installed skill opens its collection too, with OPEN ON GITHUB for the repository and for the skill's folder. Without a known source there is no link, and it says so.
- One that is installed in the chosen place has no tick, and offers UPDATE if its source is the same. A name taken by another skill has none either, and says by what. Installing never replaces one.
- Skills that weren't reviewed can be installed. Their number is beside the button.
- "Where" offers THIS PROJECT or EVERYWHERE, then agents. Opened from a project, that project is chosen already. Opened from GLOBAL, EVERYWHERE is. Agents are never chosen in advance. A name that is taken is off, with the reason.
- It shows the exact command, each folder that will change, and how to undo it. The last button says what will happen: "INSTALL FOR CLAUDE IN my-project", or "INSTALL 3 SKILLS" with the agents and the place beside it.
- The button stays off until the person ticks "I've read what these can do" if, for any chosen skill, a rating is flagged, nothing was checked, or there is a `runs-on-load`, `hooks`, `allowed-tools` or `script` fact.
- After a project change: "Commit `skills-lock.json` and these folders, so that others get the same skill." Operator never commits.
- A skill's page shows source, commit and date from the lock file, CHECK FOR UPDATES, UPDATE and REMOVE. Removing asks first, and names the folders and the agents that lose it.
- For a folder as the source, it says that the tool can't update it.
- Only MARK REVIEWED marks a version as reviewed. Installing doesn't, because several can be installed unread.

**Tests**
- Playwright, from a folder: install mark it reviewed, install it in a project, see it there as REVIEWED, remove, and it's gone.
- From a folder with four skills, one of them installed already and one with a name that is taken: SELECT ALL chooses the other two, and the button counts them and the unreviewed ones.
- Changing the place changes which skills can be chosen.
- A flagged skill can't be installed without the tick.
- Without Node, the help appears, and CHECK AGAIN finds it once it is there.
- Keyboard only, and the accessibility scan of each step in both modes.

**Done when:** a skill installed this way appears in `/skills` in Claude Code.

## Job 15.5: Find a skill

**Needs:** 15.4. **Files:** `electron/skills/search.ts`, `core/skills-search.ts` and tests, `src/screens/Skills/find/*.tsx`, `e2e/find-skill.spec.ts`

adam asked for this on 2027-01-01: "Operator I need a skil.. rain of data.. skills presented then dig down to review and install". The pictures in the project's files show it. adam said "Yeap do it" to them.

**Build**
- SKILLS gets FIND NEW beside INSTALLED. The line always starts with the fixed words "Operator, I need…" (adam, 2027-01-01), before, during and after a search. The person types after them, and can't change them. A screen reader hears them as the field's name.
- `searchWords(typed: string): string` leaves out the filler at the start, once: `a`, `an`, `some` or `the`, then `skill` or `skills`, or `something`, and then `to`, `for`, `that`, `which`, `can`, `with` or `about`. "a skill to review a migration" becomes "review a migration". The rest goes as it was typed. If nothing is left, nothing is sent: "Say what it should do."
- The results start with the words that were sent: "12 skills for 'review a migration'".
- `searchSkills(words: string): Promise<{ name: string; source: string; installs: number; page: string }[]>` asks `https://skills.sh/api/search?q=<words>` from the main process, with a 10-second limit, 200 characters at most and 25 results. It asks once with all the words and once with each useful one alone, at most five requests, because the list finds less the more words it gets. With up to three useful words, each is also asked as someone's name on GitHub (`owner=` on the same address), so three words make seven requests. What that person has under one of the other words comes first. A word that found nothing gets a button that opens `<name>/skills`, because the list doesn't know everyone. A listed skill that is gone from its repository is said to be gone. Of a word's own answer, only skills with that word in their name count, because the list has something even for nonsense. `mergeFound` makes one list: what more of the answers have, and higher up, comes first. Only on Return or SEARCH, never while typing. `SKILLS_API_URL` is ignored.
- Under the line, always: "Sends these words, together, one by one and as names on GitHub, to skills.sh, a public list of skills, when you press Return. Nothing about your projects or sessions."
- The answer is checked with a schema, and a result whose source or name doesn't pass the rules of 15.1 is dropped. There is no description before staging, and the screen doesn't pretend otherwise. Installs are skills.sh's own count and not a sign of safety.
- Rain falls while it searches, and the results settle out of it. It uses `onFrame`, only while `useLook().moving` is true. It never holds up a result by more than a second. Otherwise results simply appear. Screen readers hear "Searching", then the number found.
- A result opens its collection, with that skill chosen and its review open. The steps of 15.4 follow. Each result links to its repository.
- FIND A SKILL FOR THIS PROJECT, in a project, chooses that project in "where".
- Nothing searched for is kept.

**Tests**
- With a local server: results, none, an answer in another form, HTTP 429, and no answer. Each has its own words, and INSTALL SKILL with an address still works.
- `searchWords`: `a skill to review a migration`, `something that writes tests`, `skills for React`, `to do lists`, which stays whole, `a skill`, which is empty, and `skill-creator`, which stays whole.
- The fixed words are there before, during and after a search, and never in the request.
- Typing sends nothing. Return sends exactly one request, with only the words in it.
- A name or source with markup, or one that starts with `-`, is never shown as markup or run.
- With Reduce Motion and in accessible mode nothing falls, and the accessibility scan passes.

**Done when:** searching, reviewing and installing works with the keyboard alone.

## Job 15.6: Claude's plugins

**Needs:** 15.4. **Files:** `core/contract/{runtime,package,skill}.ts`, `core/contract/testkit.ts`, `plugins/claude/{operator.plugin.json,lib/packages.ts}` and tests, `core/package-review.ts`, `electron/skills/packages.ts`, `src/screens/Skills/`

**Build**
- The core calls these packages, because "plugin" already means something in Operator. The screen uses the agent's own word, from the manifest.
- Optional contract methods: `packageCommand(action: 'open' | 'stage' | 'install' | 'update' | 'disable' | 'remove', request: PackageRequest): Promise<PackageStep[]>`, `listOffers(stagingDir: string): Promise<PackageOffer[]>`, `readPackage(stagingDir: string, name: string): Promise<PackageContents | null>` and `listPackages(projectDirs: string[]): Promise<InstalledPackage[]>`.
- `interface PackageRequest { source: string; name: string; scope: 'user' | 'project'; projectDir?: string; stagingDir?: string }`.
- `interface PackageOffer { name: string; description: string; runsOnInstall?: string }`. The person names a marketplace, `open` adds it in staging, and `listOffers` reads what it has from its own file there. `claude plugin list --available` isn't used: it also fetches Anthropic's whole directory, about 5 MB.
- An offer with `runsOnInstall` shows that command and "This one has to be installed in Claude Code", and is never staged. An archive with `headersHelper` counts too, because that is a command that runs while installing. The other offers are chosen and staged one at a time.
- Only the plugin knows where its agent puts files in staging, so the core hands over the staging folder and no path inside it. What the plugin reads has to be inside that folder, links followed. There is one exception: for a marketplace in a folder on this computer, `marketplace.json` stays in the folder that the person named, and that folder may be read too.
- `interface PackageStep { program: string; args: string[]; env?: Record<string, string>; cwd?: string }`. The plugin only says what to run. The core shows it, runs it with `runTool`, and refuses a program that isn't in the manifest's new `access.runs`.
- Staging: `claude plugin install <name> --marketplace <source> --json` with `CLAUDE_CONFIG_DIR` in staging. Installing for a project: `claude plugin marketplace add <source> --scope project`, then `claude plugin install <name>@<marketplace> --scope project --json`. If Claude Code has that marketplace already, `claude plugin marketplace update <marketplace>` goes in between, because adding it again keeps the old copy. Removing uses the scope it was installed at. It leaves the marketplace in the settings and says so, because Operator can't tell who added it. Taking it out would need a new step in the contract. It passes `--keep-data`, unless the person ticks "Also delete what the plugin saved", which is off at first. `PackageRequest` gets `deleteData?: boolean` for it.
- Never `-y`: a marketplace can name a command that runs while installing. If Claude Code reports one that `listOffers` didn't, show it and stop in the same way.
- `SkillDef` gets an optional `notLoaded`: one sentence from the plugin that says why its agent passes over a skill that is there, such as "Copilot loads only the first skill of a name: .github/skills/one". Only the plugin can know this, because other agents do load both. The row says NOT LOADED and the page shows the sentence. The skill stays in the list and its counts, and can be reviewed and removed. It is left out when the plugin isn't sure. The sentence is shown as plain text, with 300 characters at most.
- Copilot's plugin sets it for every skill after the first of its name, in the order that Copilot looks. It can also do so for a skill that Copilot refuses or that is switched off, where that can be told for certain. Then those words leave its `limits`.
- Review lists everything that can run, with each command and file: hooks, monitors, mods, MCP and LSP servers, and `bin/`. Then agents, commands and skills, the last with ticket 14's facts. It always needs the tick, and says "Nobody rated this" and whether its marketplace updates by itself.
- Claude Code notices an update only when the plugin's version number changes. So CHECK FOR UPDATES says "No new version number", never that the files are the same.
- A marketplace that is a folder on this computer is read live: what changes there later is used without a review. The review and the plugin's page say so, and the first needs the tick.
- `PackageContents` names the other plugins and the npm packages that a plugin depends on. Claude Code installs those plugins unread, so Operator doesn't install one that brings any, and says so. npm packages are downloaded while installing and aren't reviewed: the review names the lock file that lists them and says that.
- After installing or updating, compare the files with the reviewed ones, apart from `.in_use`. If a new plugin differs, uninstall it. If an update differs, switch the plugin off at that scope with `disable` and say so, because the old version can't be put back.
- `access.writes` in Claude's manifest stays empty: Claude Code does the writing. Its `README.md` says so, and names the `claude` program and the setting for its path.

**Tests**
- Two different skills of one name in two folders that Copilot reads: both are listed, and the second says why it isn't loaded. Another agent that loads both says nothing.
- A marketplace folder with a plugin that has one of everything: each is listed with its command.
- A command source is shown, and neither staged nor run.
- A marketplace with three plugins lists all three without staging any. One whose file can't be read says so.
- A link that leads out of staging, or out of the named folder, isn't followed.
- A plugin that depends on another plugin can't be installed, and the screen names the other one.
- Removing keeps the plugin's saved data, unless the tick is set.
- A marketplace in a folder says that later changes skip the review.
- With the real `claude` in temporary folders, where CI has it: install in a project, and both the plugin and its marketplace are in `.claude/settings.json`.
- Staging changes nothing in the real settings folder.
- `demo` has one package, so the screens can be tested without Claude Code.

**Done when:** a plugin installed this way appears in `/plugin` in Claude Code.

## Job 15.8: The phrase and the kit drop

**Needs:** 15.5. Comes before the try in 15.7. **Files:** `core/eggs.ts` and test, `src/eggs/KitDrop.tsx` and test, `src/ascii/art/kit-*.txt`, `core/config.ts`, `src/screens/{Skills/find,Settings}/`

An easter egg that adam asked for, and wants here (2027-01-01). It came from ticket 17. The rules of its plan hold: a nod and not a copy, so the drawings, movement and words are ours, and no scene of the film is restaged.

**Build**
- It starts only in the skills search, on Return or SEARCH. Nobody's typing is watched anywhere else, so it can't get in the way of the single keys.
- `matchesKitPhrase(words: string): boolean` on what the person typed after "Operator, I need…", before `searchWords` changes it. Lower-case it, treat punctuation as spaces, and split into words. It matches with at least two `guns`, since the line already has the rest.
- A match sends nothing to skills.sh.
- The kit drop, about 8.6 seconds: kit rushes at you out of the middle with a stream of characters, falls and piles up until the window is full. Then the pile breaks up into rain, and the search is back with its words still in it. adam asked for the rush on 2027-01-02 **[adam]**.
- A link to a YouTube search for the scene shows during the drop, and below the search field until something else is typed **[adam]**. It opens in the browser, and only when pressed. Nothing of the film is in the app.
- The equipment is our own joke about what agents carry: foam-dart blasters, water pistols, spanners, cable reels, rubber ducks, floppy disks. At least 8 pieces, each at most 24 by 8. No real weapons.
- Escape, any key, or a click anywhere but on the link ends it at once. With Reduce Motion and in accessible mode, one still picture of the full pile shows for 6 seconds, with the link. Screen readers hear "Kit delivered."
- Agents carry on being read throughout. If the window is hidden, the drop ends.
- One setting, "Surprises", on by default, with its control in SETTINGS. Off, the phrase is an ordinary search.
- It isn't in the help or the README.

**Tests**
- `matchesKitPhrase` is true for `guns, lots of guns`, `i need, guns lost of guns` and `Guns. Lots of GUNS!`, and false for `guns`, `gunshot guns` and an empty string.
- With a local server: the phrase sends no request. With Surprises off it sends one.
- Afterwards the same words, scroll position and focus are back, also after Escape.
- With Reduce Motion nothing rushes or falls.
- The link opens the search once for each press, and nothing by itself.
- It stays under the frame budget.

**Done when:** tests pass, and nothing in it looks taken from the film.

## Task 15.7: Try it on a Mac (person)

With the app opened from the Dock: search for something, and install a public skill you want in a test project, for one agent, and look at its ratings. Open a repository of several, such as `abuxton/skills` from its `shields` skill, review them and install some. Use it, and watch its stream in the rain. Check for updates, then remove it. Do the same with one Claude plugin.

Tried on 2027-01-01 by Claude on adam's Mac, with the real skills.sh, `abuxton/skills`, and plugins from `anthropics/claude-plugins-official` and `anthropics/claude-code`. It passed, and its three finds are fixed. Not tried: updating a plugin, installing for every project, a search for nonsense after its fix, and a listed skill that is really gone. On 2027-01-02 searching by someone's name passed there too. Asking an installed agent what to search for is parked for a later stage (#125).
