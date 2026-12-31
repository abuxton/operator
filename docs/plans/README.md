# Operator plans

One plan per ticket. The [design spec](../specs/2026-12-31-operator-design.md) holds every shared decision and type; plans refer to it by section and don't repeat it.

## Handing this to Until

These documents use [Until](https://until.dev/readme)'s terms:

| Until | Here |
|---|---|
| Ticket: an outcome you want | One plan file, and one GitHub issue under the epic |
| Plan: the outcome, the approach and what's out of scope, reviewed before work starts | The top half of the file |
| Job: a step one agent finishes in one session | Each `Job` section |
| Task: a step a person does | Each `Task` section |

Until's public docs, read on 2026-12-31, describe no import from GitHub issues or files. So the handoff is one ticket at a time:

1. In the repo, run `untl workspace` and then `untl workspace start`.
2. Tell your agent: *"Run `untl brief`. Create a Ticket and its Plan from `docs/plans/01-foundation.md`, following `docs/specs/2026-12-31-operator-design.md`. Make one Job per Job section and one Task per Task section, keep their order and dependencies, and link the GitHub issue."*
3. Review and approve the Plan. That releases its Jobs.
4. Bring in the next ticket when the ones it depends on are merged. Later plans may need small corrections from what earlier ones taught.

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
| 08 | [Organise and tidy sessions](08-session-actions.md) | 04, 06 | v1 |
| 09 | [Tokens and Activity screens](09-tokens-activity.md) | 04, 06 | v1 |
| 10 | [Installers and updates](10-release.md) | 04 | v1 |
| 14 | [See and review skills](14-skills.md) | 06 | first after v1 |
| 15 | [Install and remove skills](15-install-skills.md) | 14 | first after v1 |
| 11 | [Plugins from outside the app](11-external-plugins.md) | 06 | next |
| 12 | [Cloud sessions](12-cloud.md) | 06 | next |
| 16 | [Load sounds](16-load-sounds.md) | 05 | next |
| 13 | [Stream shorthand](13-stream-shorthand.md) | 05 | nice to have |

02 and 03 can run side by side. So can 05, 06 and 07. 14 and 15 come first after v1; they have higher numbers because they were added later. The first version worth using is after 04.

## Rules for every job

- One job is one branch and one pull request into `main`. Its title starts with the job number, e.g. `2.3: restart crashed plugins`.
- Write the listed tests first and see them fail.
- Before opening the pull request, `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` all pass. Lint allows no warnings.
- Library versions match gridwatch's `develop` `package.json` unless the plan says otherwise. New dependencies beyond spec section 3 need adam's agreement.
- Files ported from gridwatch keep the MIT notice (spec section 3). Take them from commit `f13fded`.
- No real transcripts, names or paths in fixtures. The repo is public.
- No agent names outside `plugins/` (spec section 4.7).
- Colours come from `--op-*` variables only.
- If a job can't be done as written, stop and ask. Don't widen the contract or the scope to get past it.
