# Operator plans

One plan per ticket. The [design spec](../specs/2026-12-31-operator-design.md) holds every shared decision and type; plans refer to it by section and don't repeat it.

## Who builds this

Claude does, one ticket at a time, starting with 01 (adam, 2026-12-31). Each job ends in a pull request for adam to review. Bring in a ticket when the ones it needs are merged. Correct later plans as earlier ones teach us something.

**Before starting a ticket, review it** (adam, 2027-01-01). Plans were written early, and the app has moved on since:

1. Sum up in a few plain sentences what the ticket gives the person.
2. Compare the plan with what `develop` contains and what has been decided since. Is it still wanted? Is anything already built, missing or wrong? Would the result be good?
3. Correct the plan, and note the date of the review in its Approach.
4. Post the summary. Start if the plan still holds. Ask first if what the person gets would change.

In each plan, a `Job` is a step one agent finishes in one session, and a `Task` is a step a person does.

The plans were written so [Until](https://until.dev/readme) could run them too, and still can: a plan file is an Until Ticket, its top half is the Plan, and the Jobs and Tasks keep their names.

## Order

| # | Ticket | Needs | Release |
|---|---|---|---|
| 01 | [App foundation](01-foundation.md) | none | v1 |
| 02 | [Plugin host and contract](02-plugin-host.md) | 01 | v1 |
| 03 | [Matrix look and adjustable colours](03-matrix-look.md) | 01 | v1 |
| 04 | [Claude CLI plugin and Sessions screen](04-claude-cli-sessions.md) | 02, 03 | v1 |
| 05 | [Live workload rain](05-workload-rain.md) | 04 | v1 |
| 06 | [Copilot CLI plugin](06-copilot-cli.md) | 04 | v1 |
| 07 | [Claude desktop plugin](07-claude-desktop.md) | 04 | v1 |
| 20 | [What Operator can and can't watch](20-support-list.md) | 02, 04 | v1 |
| 18 | [Ollama: terminal chats and live usage](18-ollama.md) | 04, 20 | v1 |
| 19 | [Apple's model](19-apple-model.md) | 04, 20, 18 | v1 |
| 21 | [Our own start-up, error and confirmation art](21-own-art.md) | 04, 05 | v1 |
| 22 | [One config file, and a map of every default](22-config-file.md) | 04, 05 | v1 |
| 23 | [A page for every plugin](23-plugin-pages.md) | 02, 20 | v1 |
| 24 | [Keyboard control and a help panel](24-keyboard-and-help.md) | 05 | v1 |
| 08 | [Organise and tidy sessions](08-session-actions.md) | 04, 06, 22 | v1 |
| 09 | [Tokens and Activity screens](09-tokens-activity.md) | 04, 06, 22 | v1 |
| 10 | [Installers and updates](10-release.md) | 04 | v1 |
| 25 | [Meet accessibility standards](25-accessibility.md) | 24 | 0.1.1 |
| 26 | [Mac menus and a menu bar icon](26-mac-menus.md) | 24 | 0.1.1 |
| 14 | [See and review skills](14-skills.md) | 06 | 0.1.2 |
| 15 | [Install, update and remove skills](15-install-skills.md) | 14 | 0.1.2 |
| 27 | [Codex CLI plugin](27-codex.md) | 04, 14, 20 | 0.1.3 |
| 28 | [Grok CLI plugin](28-grok.md) | 27 | 0.1.3 |
| 29 | [OpenCode plugin](29-opencode.md) | 28 | 0.1.3 |
| 30 | [Pi plugin](30-pi.md) | 29 | 0.1.3 |
| 31 | [Performance](31-performance.md) | 15 | 0.1.3, in part |
| 11 | [Plugins from outside the app](11-external-plugins.md) | 06 | next |
| 12 | [Cloud sessions](12-cloud.md) | 06 | next |
| 16 | [Load sounds](16-load-sounds.md) | 05 | after 0.1.3 |
| 17 | [Easter eggs](17-easter-eggs.md) | 05 | next |
| 13 | [Stream shorthand](13-stream-shorthand.md) | 05 | nice to have |

Voice control ("hey operator", spec section 5.6) and patterns in the rain that give away data (section 5.2) come later and have no tickets yet.

The first version covers Claude CLI, Claude desktop, Copilot, Ollama and Apple's model, and leaves out Claude cloud (adam, 2026-12-31).

02 and 03 can run side by side. So can 05, 06, 07 and 20.

The first release is 0.1.1 (2027-01-01). It has everything planned for the first version, and also 25 and 26. 0.1.2 (2027-01-02) adds 14 and 15, and is the first that Homebrew installs (10.10). 0.1.3 (2027-01-02) adds Codex, Grok, OpenCode and Pi (27 to 30), the arrow keys on every screen (24.6), one fall of rain in accessible mode, and faster rain and reading (31).

**What comes next:**

| When | What |
|---|---|
| When someone has time at a Mac | 25.5, VoiceOver. 26.3, the menus and the icon |
| In this order (adam, 2027-01-01) | Skills, 14 and 15, are done. Next, the review and refactor for performance ([31](31-performance.md), issue #84). 16, load sounds, is built and waits for a day of listening (16.2). 17, the other easter eggs. 8.5, archive and delete |
| Later, in any order | 10.5 to 10.8, 18.1, 19.1 and 19.2. 11, 12 and 13. The project map (issue #45) |

14 and 15 come first after v1; they have higher numbers because they were added later. The first version worth using is after 04.

## Branches

Gitflow (adam, 2026-12-31), so every branch up for review has a name that says what it is.

| Branch | Starts from | Merges into | For |
|---|---|---|---|
| `main` | | | Released versions only. Each release is tagged here. |
| `develop` | `main` | | Finished work, waiting for a release |
| `feature/<ticket>-<name>`, e.g. `feature/02-plugin-host` | `develop` | `develop` | A ticket or one of its jobs |
| `bugfix/<what-it-fixes>` | `develop` | `develop` | A fix to unreleased work |
| `release/<version>` | `develop` | `main`, then back into `develop` | Version number and last fixes |
| `hotfix/<what-it-fixes>` | `main` | `main`, then back into `develop` | An urgent fix to a release |

[How a release is cut](../releasing.md) has the steps, from the release branch to the Publish button.

`Closes #12` only works for pull requests into the default branch. While that is `main`, close the issue by hand when its last job merges into `develop`.

## Rules for every job

`CLAUDE.md` carries these too, once 01 is merged. Change both together.

- Branches follow gitflow, below.
- A pull request holds one job, or a whole ticket when its jobs are small. Its title starts with the number, e.g. `2.3: restart crashed plugins`.
- Write the listed tests first and see them fail.
- Before opening the pull request, `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` all pass. Lint allows no warnings.
- Library versions match gridwatch's `develop` `package.json` unless the plan says otherwise. New dependencies beyond spec section 3 need adam's agreement.
- Files ported from gridwatch keep the MIT notice (spec section 3). Take them from commit `f13fded`.
- No real transcripts, names or paths in fixtures. The repo is public.
- No agent names outside `plugins/` (spec section 4.7).
- Colours come from `--op-*` variables only.
- New IPC calls are added to `OperatorApi` in `core/api.ts` and answered with `handle()` in `electron/main.ts`.
- If the person has to change something outside Operator, say what, why and how to undo it, and help (spec section 5.10). Never change it silently. Every setting has a control in the app.
- If a job can't be done as written, stop and ask. Don't widen the contract or the scope to get past it.
