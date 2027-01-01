# 14: See and review skills

**Needs:** 06. **Spec:** section 4.9 and the `AgentRuntime` methods in 4.4.

## Outcome

A SKILLS screen shows every skill installed globally and in each project, across agents, and helps the person judge what each one can do.

## Approach

Each plugin names its agent's folders. Reading such a folder is the same work for every agent, so it is shared in `core/skill-folders.ts`. Everything else is the core's too: grouping, review facts, and the record of what has been reviewed. gridwatch has a tested Claude skill lister to port. Review facts come from fixed rules and state what is there, without a verdict, because a "safe" label that is wrong is worse than none.

Reviewed on 2027-01-01, before building: the plan holds. What changed since it was written is worked in below.

## Out of scope

Installing and removing (15). Editing. gridwatch's skills graph and orchestrator. A review written by an AI.

## Job 14.1: Skill methods and the Claude lister

**Files:** `core/contract/{runtime,skill}.ts`, `core/contract/testkit.ts`, `core/skill-folders.ts` and test, `plugins/claude/{agent.ts,lib/skills.ts}` and tests, `plugins/demo/`, `docs/plugins/guide.md`, `examples/plugin-template/`

**Build**
- Add `SkillDef`, `listSkills` and `readSkillFile` to the contract, with schemas. `describeAgentContract` in the test kit checks unique `refId`s, that an unknown `refId` or file name gives `null`, and that a scan changes nothing on disk. The guide, the reference and the template get them in the same pull request.
- Port `listClaudeSkills`, `resolveSkillFile` and `claudePluginRoots` from gridwatch `electron/claude-config.ts`, with their tests.
- Folders: `<claude dir>/skills` (`user`), `skills/synced/<org>` (`synced`), enabled plugins (`plugin`), and `.claude/skills` in each project folder and its parents up to the repository root (`project`). Also managed skills (`managed`). A plugin that is switched off isn't listed, and one that belongs to one project counts only there. Check the current [Claude Code docs](https://code.claude.com/docs/en/skills).
- `hash` covers sorted relative names and contents. `folderId` is a hash of the real path.
- `folder` is the path that the person sees. Job 15 names it before removing anything.
- A file whose text isn't shown says why in `unread`: binary, a link that leads outside, no access, or git's history.
- Limits: 200 files and 5 MB per skill. Beyond that, list it with `hash: ''` and the fact "Too large to review here".
- `demo` gets four skills: plain, one with every review fact, one in a project, and one from a plugin. It gets no second agent, because that would change the counts in many tests.

**Tests**
- A symlinked skill is listed. Two links to one folder have the same `folderId`.
- A folder without `SKILL.md` isn't a skill. Broken frontmatter falls back to the folder name.
- `readSkillFile(ref, '../../.ssh/id_rsa')` is `null`. So is a file that is a link to somewhere outside the skill.
- Changing one byte in any file changes `hash`. Touching a file doesn't.

**Done when:** the contract test kit passes for `claude` and `demo`.

## Job 14.2: The Copilot lister

**Needs:** 14.1. **Files:** `plugins/copilot/{agent.ts,lib/skills.ts}` and tests

**Build**
- Personal: `~/.copilot/skills` and `~/.agents/skills`. Project: `.github/skills`, `.claude/skills` and `.agents/skills`, in the project's folder and its parents up to the repository root. Also its plugins, and the folders in the variable `COPILOT_SKILLS_DIRS`.
- An app opened from the Dock doesn't get variables that are set in a terminal. So Operator can miss `COPILOT_SKILLS_DIRS`, and the plugin's `limits` say so.
- Read on 2026-12-31 from [GitHub's docs](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-skills); check them again.

**Tests**
- A project's `.claude/skills/x` listed by both agents has the same `folderId`.
- The contract test kit passes.

**Done when:** only `plugins/copilot/` changed.

## Job 14.3: Review facts

**Needs:** 14.1. **Files:** `core/skill-review.ts` and test, `electron/skill-store.ts` and test

**Build**
- `reviewSkill(files: { name: string; text: string | null; linkTarget?: 'inside' | 'outside' }[], installedNames: string[]): SkillFact[]`. `text: null` means binary.
- `interface SkillFact { kind: 'runs-on-load' | 'allowed-tools' | 'hooks' | 'script' | 'binary' | 'url' | 'hidden-text' | 'outside-link' | 'same-name'; file: string; line?: number; detail: string }`, with the rules in spec section 4.9.
- The skill store keeps `{ [folderId]: { hash, reviewedAt } }` in `<userData>/skills.json`, and the project folders the person has added.
- Review state: `never`, `reviewed`, `changed`.

**Tests**
- One case for each kind, and a plain skill with none.
- `` !`git diff HEAD` `` at the start of a line is `runs-on-load` with detail `git diff HEAD`. `` a!`b` `` isn't. A ` ```! ` block is, with every line.
- A zero-width space and a right-to-left override are each `hidden-text`, shown as their code point. An emoji joined with U+200D isn't.
- Malformed frontmatter still gives the facts found in the body.
- A 1 MB single-line file finishes in under 200 ms.

**Done when:** tests pass.

## Job 14.4: SKILLS screen

**Needs:** 14.2, 14.3. **Files:** `src/screens/Skills/*.tsx`, `src/shell/screens.ts`, `src/ascii/solids.ts`, `core/{api,keys,menu,workload}.ts`, `src/help/about.ts`, `docs/accessibility.md`, `e2e/skills.spec.ts`

**Build**
- API: `skills.list()`, `skills.readFile(refId, name)`, `skills.markReviewed(refId)`, `skills.addProject()`, `skills.removeProject(projectId)`. `addProject` opens a folder picker in the main process.
- SKILLS comes after ACTIVITY in the sidebar. So the keys for screens run from 1 to 7, and PLUGINS and SETTINGS become 6 and 7.
- The screen has its words in the help, its place in the Mac's menus, and works in accessible mode and with the keyboard alone.
- Two tabs, GLOBAL and PROJECTS, the second grouped by project. Search over name and description. Filters for agent, scope and review state.
- Row: name, description, sigils of the agents that can use it, scope, tokens, review state, number of facts, and "used in 4 sessions", which opens SESSIONS filtered to them.
- Detail: facts first, each linking to its file and line. Then the files as plain source with line numbers. Then MARK REVIEWED.
- Each skill is a rain target. A skill stream on RAIN now opens its skill, or its session if the skill is no longer installed.

**Tests**
- Playwright with the Claude and Copilot plugins on temporary folders: a skill that both read appears once, with two sigils.
- Playwright with `demo`: marking a skill reviewed and then changing its file shows CHANGED SINCE REVIEW.
- A `SKILL.md` containing `<script>` or `<img onerror>` appears as text.
- The all-facts skill lists each fact, and choosing one scrolls to its line.
- With no skills anywhere, the empty state names the folders looked in.
- The accessibility scan covers SKILLS and an open skill, in both modes.

**Done when:** the person's own skills appear under the right scope and agents.

## Task 14.5: Check it against your machine (person)

Compare GLOBAL with `/skills` in Claude Code and `copilot skill list`. Open two or three projects. Report anything missing, and any fact that is noise.
