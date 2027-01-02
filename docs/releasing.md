# Cutting a release

How a finished `develop` becomes a version people can install. It follows the gitflow table in [docs/plans/README.md](plans/README.md#branches), and it is kept light because one person runs this project.

**Status:** [the workflow](../.github/workflows/release.yml) is in use. The first release is 0.1.1. 0.1.0 had one candidate and was never released, because adam chose to go straight to 0.1.1 with what had been built since. Gitflow and the free signing are adam's decisions. The rest is a proposal until adam has read it.

## Who does what

| | |
|---|---|
| adam | Says when to cut a release, tries the candidate, approves the merge into `main`, and presses Publish |
| Claude | Makes the branch, the version number, the notes, the pull requests and the tags, once adam has said to |
| GitHub Actions | Tests, builds the Mac app and puts it in a draft. It never publishes |

There is no calendar. A release is cut when `develop` has something worth having.

## Version numbers

`MAJOR.MINOR.PATCH`. The first is `0.1.1`.

- **Minor**, `0.2.0`: anything new.
- **Patch**, `0.2.1`: fixes only. 0.1.1, 0.1.2 and 0.1.3 are exceptions: they have new features. 0.1.0 was never released, and adam keeps 0.2.0 for the version that feels finished.
- **`1.0.0`**: when other people's plugins can rely on the plugin contract (ticket 11). The contract has its own version number, which doesn't follow the app's.
- **Candidates**: `0.2.0-rc.1`, then `-rc.2`.

`package.json` holds the number, and the tag is the same with a `v` in front. `develop` keeps the number of the last release. Between releases, a clone is told apart by the commit in its version tag.

## A normal release

1. **Branch.** Make `release/0.2.0` from `develop`. From here it only gets fixes. New work carries on in `develop`.
2. **Number.** Run `npm version 0.2.0-rc.1 --no-git-tag-version`, which also changes `package-lock.json`, and commit.
3. **Pull request into `main`.** Open it now, as a draft, so that every check runs on each push.
4. **Candidate.** Tag the branch `v0.2.0-rc.1`. The workflow makes a draft release with the Mac app.
5. **Try it.** adam downloads the installer from the draft and uses it for a day. Fixes go into the release branch, each with a new candidate.
6. **Final number.** Set `0.2.0`, commit, and wait for the checks. adam approves, and the pull request is merged into `main` with a merge commit.
7. **Tag.** Tag that merge commit `v0.2.0`. The workflow runs again, from the tag, into a new draft. If Git is set to sign tags and can't, `git push origin <commit>:refs/tags/v0.2.0` makes a plain one. v0.1.1 and v0.1.2 are unsigned too; what proves a download is the record from the workflow.
8. **Back into `develop`.** Merge `main` into `develop` by pull request, before publishing. A clone on `develop` can then get the release as soon as it hears of it.
9. **Publish.** adam opens the installer from the final draft once, reads the notes, and presses Publish.
10. **Homebrew.** Claude runs the script that updates the cask from the published release, and opens a pull request into `main` from `release/0.2.0-brew`. adam approves it. Until it is merged, people who use brew stay on the version before. The first time, this adds the cask.
11. **Tidy.** Delete the candidates' drafts and the release branch. Keep the tags.

Always use merge commits here, never squash. Squashing makes `main` and `develop` look different when they aren't, and the next release then conflicts.

## What has to pass

Before a candidate:

- Lint, type check, unit tests, build and window tests, on Linux and macOS. Releases are for Apple silicon Macs only, for now **[adam]**.
- The packaged app starts and lists sessions from an invented home folder. It has the licence texts and no demo plugin.
- No ticket in the release is waiting for a person's check.

Before publishing:

- adam has used a candidate for a day with real sessions, and nothing in it lost or changed anything of theirs.
- An update from the previous release keeps the config, tags, notes and history. The first release checks this from a clone instead.
- The README matches what the version does, and every picture in it was made with demo data.

## Notes

They live in one place, the GitHub release. GitHub's list of merged pull requests is the start, and Claude rewrites it for someone who hasn't followed the work:

- What is new, in a few sentences
- What was fixed
- What is limited, and what nobody has tried
- How to install it, with Homebrew or by hand, and the Open Anyway step. [Installing](installing.md) has the words

No real session names, paths or pictures.

## An urgent fix

1. Make `hotfix/<what-it-fixes>` from `main`. Fix it, with a test that failed before, and raise the patch number.
2. Open a pull request into `main`. The same checks apply. A candidate is optional, but adam still tries the draft.
3. Tag, merge `main` back into `develop`, publish, and update the cask, as in steps 7 to 10. If a release branch is open, merge `main` into that too.

## When a release is bad

- **Never move or reuse a published tag**, and never swap a file in a published release. People may already have it.
- Mark the release as a pre-release on GitHub. Operator then stops announcing it, and the one before becomes the latest again.
- If the cask points at it already, revert that pull request on `main`, so that nobody new gets it from brew. People who have it keep it.
- Cut a fix with a higher number. An older version can't be offered to people who have the bad one, because Operator only announces newer ones.
- A candidate, or a final draft that was never published, can simply be deleted. Use the next number for another candidate.

## How Operator finds a release

This is built already (10.3).

- Once a day it asks GitHub for the repository's latest release. Drafts and pre-releases don't count, so nobody hears about a candidate.
- It compares the release's tag with its own number. `0.2.0` is newer than `0.2.0-rc.1`, so someone on a candidate hears about the final version. They don't hear about the next candidate.
- **An installed app** shows the new version in its version tag, and GET opens the release page. It doesn't replace itself (10.5 to 10.7).
- **An app installed with Homebrew** shows the same notice, with the `brew upgrade` command to copy (10.10). brew itself reads the cask on `main`, and never looks at drafts.
- **A clone** shows the same notice, but UPDATE follows its branch, not the release. On `main` it gets releases only. On `develop` it gets everything merged so far, released or not.

`git clone` gives `main`, which has the latest release. The README tells people to stay on `main` unless they want the newest work.

## What the workflow does (10.9)

- Starts from a pushed `v*` tag only. Stops if the tag and `package.json` differ, if a final tag isn't on `main`, or if a candidate's tag isn't on its release branch or a hotfix branch.
- Runs the same checks as CI, from the same file. The draft gets the very installer that those checks opened, not a second build.
- Signs a record that this workflow built the file. [Installing](installing.md#checking-where-a-download-was-built) says how to check it. The record is public and permanent, also for a candidate.
- Marks a candidate's draft as a pre-release, so that publishing one by mistake announces nothing.
- Makes no "latest" decision and has no publish step.
- Gives permission to write only to the job that fills the draft, which installs no packages. Every action is pinned to a commit, and packages' install scripts don't run. `scripts/workflows.test.mjs` checks all of this.
- Run again for the same tag, it replaces the installer in the draft and keeps the notes. It never touches a published release. After a week the installer is gone from the run, so choose "Re-run all jobs" then, not only the last one.
