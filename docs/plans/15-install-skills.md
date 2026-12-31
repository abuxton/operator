# 15: Install and remove skills

**Needs:** 14. **Spec:** section 4.9 (installing, removing), 4.8.

## Outcome

The person can fetch a skill from GitHub or a folder, review it, and install it for chosen agents, globally or in one project, without leaving Operator. They can remove it again.

## Approach

Fetching, unpacking and reviewing happen in Operator's own folder, where no agent looks. A skill reaches an agent only when the person presses INSTALL on the version they reviewed. The hash shown at review is checked again just before the copy, so what was reviewed is what is installed.

## Out of scope

Private repositories. Updating installed skills. Installing whole plugins. Searching a skills directory. Switching skills on and off.

## Job 15.1: Fetch and stage

**Files:** `electron/skills/{source,fetch,stage}.ts` and tests

**Build**
- `parseSource(input: string): { owner: string; repo: string; ref?: string; path?: string } | { error: string }`. Accepts `owner/repo`, `https://github.com/owner/repo` and `…/tree/<ref>/<path>`.
- Resolve the ref to a commit through `api.github.com`, then download that commit's archive. HTTPS only. Redirects only to `codeload.github.com`. 30-second limit, 50 MB download, 200 MB unpacked, 5,000 files.
- Unpack into `<userData>/skill-staging/<random>/`. Refuse the whole archive for an absolute path, `..`, a link or a special file. File modes are not kept.
- `findSkills(dir): { name: string; description: string; path: string }[]`, for every folder with a `SKILL.md`.
- A local folder is copied into staging in the same way, with the same checks.
- Staging folders are deleted when the dialog closes, and all of them at start-up.
- Use an established unpacking library, and get adam's agreement for it as a new dependency (rules in `docs/plans/README.md`).

**Tests**
- Archives with `../x`, `/etc/x`, a symlink, a hard link, and too much unpacked data are each refused, leaving nothing behind.
- `parseSource` refuses `http://`, `https://github.com.evil.test/a/b`, `a`, and `a/../b`. A branch named `feature/x` in a link is resolved correctly.
- A repository with none: "No SKILL.md found in owner/repo."
- Rate-limited, offline and not found each give their own message. Not found adds: "Private repositories aren't supported yet."

**Done when:** tests pass using a local test server and no real network.

## Job 15.2: Place and remove

**Needs:** 15.1. **Files:** `core/contract/{runtime,skill}.ts`, `core/contract/testkit.ts`, `plugins/{claude,copilot,demo}/`, `electron/skills/install.ts` and tests

**Build**
- Add `skillTargets`, `installSkill` and `removeSkill` to the contract and the test kit.
- Targets. Claude: `~/.claude/skills` and `<project>/.claude/skills`. Copilot: `~/.copilot/skills` and `<project>/.github/skills`.
- Folder name: the skill's name, `/^[a-z0-9][a-z0-9-]{0,63}$/`, and not `synced` or another name the agent reserves.
- Copy to a temporary folder beside the target, check the hash, then rename into place. If the name is taken: "A skill called x is already there." Nothing is changed.
- Several targets: each is reported by itself. One failure doesn't undo the others.
- Records `{ name, source, commit, hash, installedAt, targets }` in the skill store.
- `removeSkill` refuses anything that isn't `removable`. For a link, it removes only the link.

**Tests**
- A file changed in staging between review and install: refused, and the target is untouched.
- A copy that fails half-way leaves no folder with the skill's name and no temporary folder.
- Removing a linked skill leaves the shared folder complete.
- `removeSkill` on a synced or plugin skill is refused.
- An existing skill is never overwritten, including when names differ only in case on a case-insensitive disk.

**Done when:** the contract test kit passes for all three packages.

## Job 15.3: Install and remove in the interface

**Needs:** 15.2. **Files:** `src/screens/Skills/install/*.tsx`, `core/api.ts`, `e2e/install-skill.spec.ts`

**Build**
- INSTALL SKILL opens four steps: source, choose, review, where. The review step is the detail view from 14.4, on the staged files.
- "Where" lists targets by agent, then global or project. Targets where the name is taken are disabled, with the reason. Nothing is chosen in advance.
- The final button says exactly what will happen: "INSTALL FOR CLAUDE, GLOBALLY". Agent names come from manifests.
- If there are `runs-on-load`, `hooks`, `allowed-tools` or `script` facts, the button stays off until the person has ticked "I've read what this skill can run".
- Installing marks that version REVIEWED. The detail view shows source, commit and date, linking to that commit.
- REMOVE uses the capsules confirmation and names the folder. For a project skill it adds: "This project's repository may track this folder."

**Tests**
- Playwright, from a local folder to `demo`: install, see it in GLOBAL as REVIEWED, remove, and it's gone.
- A skill that runs commands can't be installed without the tick.
- Closing the dialog at any step leaves no staging folder.

**Done when:** a skill installed this way appears in `/skills` in Claude Code.

## Task 15.4: Install one for real (person)

Install a skill you want from GitHub, for one agent, in a test project. Use it, watch its stream appear in the rain, then remove it.
