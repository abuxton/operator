# 12: Cloud sessions

**Needs:** 06. **Spec:** sections 4.3, 8.

Not in the first version (adam, 2026-12-31).

## Outcome

Sessions running in the cloud appear in the rain next to local ones, if there is a supported way to read them.

## Approach

Investigate first, then decide. On 2026-12-31 Anthropic's docs described [`claude --teleport`](https://code.claude.com/docs/en/claude-code-on-the-web), an interactive picker, and a [Compliance API](https://platform.claude.com/docs/en/api/compliance/apps/sessions/remote/list) that lists an organisation's remote sessions with a compliance key. Neither is a documented way for one person to list their own sessions from a program. Building on an undocumented endpoint would break without notice and could put the person's sign-in at risk, so it isn't an option here.

## Out of scope

Reading sign-in tokens from other apps. Undocumented endpoints. Starting or steering cloud sessions.

## Job 12.1: Find out what is supported

**Files:** `docs/research/cloud-sessions.md`

**Build**
- For Claude Code in the cloud, GitHub Copilot's cloud agent and any other the person names: is there a documented way to list one person's sessions with status? For each: link, date read, sign-in needed, plan needed, fields, rate limits.
- Try each one that is documented, with the person's agreement and their own account, and record what came back with private details removed.
- What the contract would need: whether it takes a secret (12.3), and slower polling for network platforms.
- End with one recommendation per platform: build, wait or drop.

**Done when:** every claim has a link or a recorded result.

## Task 12.2: Decide (person)

Read the recommendations and choose which to build.

## Job 12.3: Secrets, from a variable or the keychain

**Needs:** 12.2. Only if a chosen platform takes a secret. If another ticket needs one first, this job moves there.

**Files:** `core/contract/manifest.ts`, `core/config.ts`, `electron/{secrets,plugin-settings}.ts`, `electron/plugins/spawn.ts`, tests, `src/screens/Plugins/`

**Build**
- The rules in spec section 5.9, under Secrets.
- The setting type `secret`. A manifest that gives one a `default` is refused.
- The keychain choice uses Electron's `safeStorage`, in its async form, as gridwatch's `secret-store.ts` does. If encryption isn't available, only the variable can be chosen, and Settings says why.
- `spawnPlugin` passes `env` itself: a short fixed list that a process needs to run (home, path, temporary folder, language and the system's own), plus the names in a new manifest entry, `access.env`. Skip this if ticket 11 has done it. The bundled plugins declare the ones they read now, such as `CLAUDE_CONFIG_DIR` and `COPILOT_HOME`.

**Tests**
- `{ "env": "MY_TOKEN" }` reaches the plugin that declared it. Another plugin, asked to print its environment, has neither the name nor the value.
- `"token": "abc123"` in the file is refused. The message, the log and the window never contain `abc123`.
- A variable that isn't set, or is empty, shows NOT FOUND, and the platform says `needs-setup`.
- A well-known variable that the person hasn't named isn't used.
- After saving to the keychain, the value isn't in any file as plain text. RESET EVERYTHING removes it.
- Each bundled plugin still finds its folder from its variable.

**Done when:** tests pass.

## Job 12.4: Build the chosen platform

**Needs:** 12.2, and 12.3 if it takes a secret. Planned after 12.2, as its own Plan. It should add one platform plugin and, at most, the contract additions named in 12.1.
