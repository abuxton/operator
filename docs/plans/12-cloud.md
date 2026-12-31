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
- What the contract would need, such as a `secret` setting stored with `safeStorage`, and slower polling for network platforms.
- End with one recommendation per platform: build, wait or drop.

**Done when:** every claim has a link or a recorded result.

## Task 12.2: Decide (person)

Read the recommendations and choose which to build.

## Job 12.3: Build the chosen platform

Planned after 12.2, as its own Plan. It should add one platform plugin and, at most, the contract additions named in 12.1.
