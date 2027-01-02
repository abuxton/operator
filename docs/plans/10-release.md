# 10: Installers and updates

**Needs:** 04. 10.2 can be built at any time. 10.9 comes last in the first version. **Spec:** sections 3, 8.

## Outcome

Pushing a version tag prepares a Mac app that opens and works, for adam to publish. People install and upgrade it with Homebrew or from the release page, and the app says when a newer version is out.

## Approach

Reviewed on 2027-01-01 against what is built. Still needed, with changes:

- A packaged build already works on Linux: `npx electron-builder --dir` gives an app with every plugin and the support list. Nobody has tried one on macOS or Windows.
- That package contains the demo plugin, and no licence texts at all: not ours, gridwatch's, the fonts' or those of the libraries Vite bundles. Their licences ask for them.
- gridwatch's release workflow publishes by itself at the end. Ours must stop at a draft, because publishing is a person's step (10.4).
- CI runs on Linux only, while the people who will use this are on Macs.
- One job did both the packaging and the release. They are now two, so that packaging can start while the last features are being built.

Reuse gridwatch's release workflow, with its fix for macOS builds that claimed to be damaged (gridwatch PR #48, still open on 2026-12-31).

## Out of scope

**Windows and Linux releases** are a long way off: for now this is for adam, on an Apple silicon Mac **[adam]**. Linux stays as a place where the checks run. When Windows comes, Chocolatey is a way to install it **[adam]**.

Intel Macs, until someone asks **[call]**. App stores. Updates that install without the person pressing a button.

## Task 10.1: Choose how macOS builds are signed (person)

Decided on 2026-12-31: **ad-hoc**, which needs no registered Apple developer account **[adam]**. It is free, and people have to use Open Anyway the first time. Notarising would remove that warning and allow Electron's own updater. It can be added later.

## Job 10.2: Package it

**Files:** `electron-builder.json5`, `build/`, `vite.config.ts`, `scripts/third-party.mjs`, `THIRD_PARTY_NOTICES.md`, `package.json`, `.github/workflows/ci.yml`, tests

**Build**
- Extend the minimal electron-builder config from 02 with gridwatch's `electron-builder.json5`, app id `com.abuxton.operator` and the ad-hoc identity, `"-"`. Keep the hardened runtime: electron-builder then adds the entitlement that ad-hoc builds need to start, as long as we don't supply an entitlements file of our own. A Mac arm64 DMG. Anything else that already builds can stay, but isn't published or tried. Artifacts named `Operator-<platform>-<version>-<arch>`.
- An original icon: a column of falling characters, drawn by us, readable at 16 pixels.
- `demo` is left out of installers, and a test checks the package for it. It stays in a clone. Every other plugin is included, with `plugins/support.json`, and utility processes can load them.
- `scripts/third-party.mjs` writes the licence texts of everything that is bundled, fonts included, into `THIRD_PARTY_NOTICES.md`. `lint` fails while it is out of date. The file and `LICENSE` go into the package, and About opens the notices.
- CI can be called from another workflow (`workflow_call`), because the release runs the same checks. It gets a macOS job: unit tests, window tests, and a packaged build that starts. A Windows job may stay, but it never blocks anything: a failure there is no reason to hold a merge or a release, or to spend time on it.

**Checks**
- `codesign --verify --deep --strict` passes on the built Mac app.
- The packaged app starts on the runners and lists sessions from a fixture home folder.
- `THIRD_PARTY_NOTICES.md` and the font licence are inside the package, and `demo` isn't.

**Done when:** the checks pass, and a Mac build that was downloaded, not copied, opens on a real machine after Open Anyway.

## Job 10.9: Release candidate

**Needs:** 10.2 and everything else in the first version. **Files:** `.github/workflows/release.yml`, `scripts/release.mjs`, `README.md`, `package.json`

**Build**
- [How a release is cut](../releasing.md) says what happens, in which order and who does it. Build the workflow it describes, and correct that page where reality differs. (Built on 2027-01-01, in #88. The draft gets the installer that the checks tested, not a second build. CodeQL needs no file: it is a setting on GitHub.)
- README for someone who has never seen the project: what it is, which agents it can watch, install steps with Open Anyway, and what it reads, keeps and sends. Following spec section 5.10, the steps say why macOS warns, that Open Anyway is for this app only, and how to remove Operator and everything it keeps. Screenshots are made with demo data only, never with real sessions. (Built on 2027-01-01, in #90.)
- Release notes say what is limited and what hasn't been tried.

**Checks**
- On a Mac, from the downloaded installer: first start with no config, real sessions, a second screen, an update notice, a day left running.
- The update check ignores drafts and release candidates.

**Done when:** `v0.1.0-rc.1` is a draft release whose Mac build passes those checks.

## Job 10.3: Version tag, update notice, and updating a clone

adam asked for a version tag in the left column, and for the app to update when it finds a new release. The update runs from a button (2026-12-31).

**Files:** `electron/{updates,build-info,clone-update}.ts`, `scripts/update-clone.mjs`, `core/version.ts`, tests, `src/shell/`, `src/screens/Settings/About.tsx`

**Build**
- The version is a tag at the bottom of the sidebar. It leads to SETTINGS, About. In a clone, it also shows the commit and branch.
- On start, and then daily, ask GitHub for the latest release of `abuxton/operator`. Response capped at 1 MB, 10-second limit. When there is a newer one, the tag says so, and About links to the release page. There is no banner to dismiss.
- The setting `checkForUpdates`, on by default, turns the check off.
- In a clone, About has UPDATE. With the app open, `clone-update.ts` fetches and checks. It stops with the reason if there are uncommitted changes, no branch or none to follow, commits that GitHub doesn't have, or nothing new.
- Then the app closes, and `update-clone.mjs`, a separate process, runs `git merge --ff-only` and `npm install`, builds if the app was started with `npm start`, and starts it again the same way. If a step fails, the branch and packages go back to what they were, and About says why.
- The commands are fixed in the app. Nothing from the window or from GitHub's answer goes into them.
- An installed app gets a button to the release page, until 10.7.

**Tests**
- `isNewer('0.10.0', '0.9.0')` is true. `isNewer('1.0.0-rc.1', '1.0.0')` is false. Junk is false.
- Offline or rate-limited: no notice and no error.
- A release URL outside `https://github.com/abuxton/operator/` is ignored.
- On real git repositories, with a stand-in for npm: each reason to stop changes nothing, and a failed install puts the old commit back.

**Done when:** tests pass.

## Job 10.10: Install and upgrade with Homebrew

**Needs:** 10.2, and 10.9 for the release itself. The cask is written after the first release is published. **Files:** `scripts/brew-cask.mjs` and test, `Casks/operator.rb`, `.github/workflows/ci.yml`, `electron/build-info.ts`, `core/api.ts`, `src/screens/Settings/About.tsx` and tests, `README.md`

adam asked for this on 2027-01-01: this repository is its own Homebrew tap **[adam]**. The rest is **[call]**, from Homebrew's documentation. Homebrew installed 0.1.2 on adam's Mac on 2027-01-02. The upgrade to 0.1.3 on the same day kept everything, and macOS didn't ask for Open Anyway again there, where 0.1.2 was allowed already. That is one Mac, so the docs don't promise it. Uninstalling without losing the data is untried.

**A cask, not a formula.** Both live in a tap, and both are installed with `brew install`.

| | Cask | Formula |
|---|---|---|
| Meant for | [Finished Mac apps](https://docs.brew.sh/Acceptable-Formulae) | Command-line tools, mostly built on the person's computer |
| What people get | `Operator.app` in Applications, found by Spotlight and the Dock | An app inside Homebrew's own folder, with a command to start it |
| On each upgrade | Downloads the DMG we tested | Needs Node, and downloads and builds everything again, or unpacks a download in a way formulae aren't meant for |
| macOS warning | Yes, as with any download of ours | Probably none, because nothing is marked as downloaded. That skips a check without saying so |

**In this repository, not a separate one.**

| | This repository **[adam]** | A separate `homebrew-operator` |
|---|---|---|
| To install | Two commands, and the first has the full address | One command |
| To keep up | One place. The cask is reviewed beside the app | A second repository with its own rules and access |
| What brew downloads | This whole repository, under 1 MB today | A few files |

```
brew tap abuxton/operator https://github.com/abuxton/operator
brew install --cask abuxton/operator/operator
```

Moving later is possible, but everyone who installed it would have to tap again.

**The macOS warning stays.** Homebrew's official list [stopped taking apps that fail Apple's check](https://github.com/Homebrew/brew/issues/20755) in September 2026, and its option to skip the check is going away. Our own tap may still offer the app. Some taps then remove macOS's download mark with a script during the install. Ours doesn't: that would switch off a check on the person's computer **[call]**. So the first start needs Open Anyway, and so may the first start after each upgrade, because macOS may see each ad-hoc build as a new app. The cask's `caveats` say this before anyone is surprised by it. Since [Homebrew 6](https://docs.brew.sh/Tap-Trust), people also have to trust a tap that isn't Homebrew's own. Installing by the full name trusts this one cask only.

**Build**
- `scripts/brew-cask.mjs <version>` writes `Casks/operator.rb`. It downloads the DMG from the published release, works out its SHA-256 and fills in the version. It refuses a draft, a pre-release, and a version that isn't newer. Nobody types a checksum.
- The cask has the Apple silicon DMG, `depends_on arch: :arm64` and the lowest macOS the built app names. `uninstall quit:` closes Operator before an upgrade replaces it. There is no `auto_updates`, because Operator doesn't replace itself, and no script that runs on the person's computer.
- `zap` lists Operator's data and config folders. Only `brew uninstall --zap` removes them: a plain uninstall keeps tags, notes and settings. The README says so.
- The cask changes only after adam has pressed Publish, by a pull request from `release/<version>-brew` into `main`. `brew` reads the default branch, which is `main`, so `develop` never matters to it. The change reaches `develop` with the next merge back.
- CI runs `brew style` and `brew audit --cask` on a Mac when the cask changes, then installs it, starts it and removes it. The runner is thrown away afterwards, so nothing there needs Open Anyway to be skipped on anyone's computer.
- **In the app.** `electron/build-info.ts` tells three kinds of install apart: a clone, brew (`Caskroom/operator` exists in Homebrew's folder and the app isn't a clone), and a plain download. For brew, About shows `brew upgrade --cask abuxton/operator/operator` with COPY in place of GET, and that brew closes Operator first. Operator never runs it. It adds that brew may have a new version a little later than GitHub.
- 10.7, if it is ever built, leaves brew installs alone.

**Tests**
- The script gives the same file for the same release. A draft, a pre-release, an older version, and a download that stops half-way each change nothing.
- The cask holds no `postflight`, no `xattr`, and no address outside this repository's releases.
- Each of the three kinds of install shows its own way to update, and only that.

**Done when:** on adam's Mac, with their yes: tap, install, Open Anyway, an upgrade from one release to the next with tags and notes intact, and an uninstall that keeps them. Write down whether Open Anyway is asked for again.

## Task 10.4: Publish (person)

Try the draft release on your own machine, then publish it.

## Updating an installed app

Jobs 10.5 to 10.7 come after the first release, and are a proposal that adam hasn't reviewed. Without an Apple account, Electron's own updater can't be used on macOS, so Operator would replace itself with a small script of its own, as it does for a clone. Nobody has confirmed yet that macOS allows this.

## Job 10.5: Try it on a Mac first

**Needs:** 10.9. **Files:** `docs/research/self-update.md`

**Build**
- Make two ad-hoc signed builds. Let the first download the second, close, be replaced by a script and open again. Do it on a real Mac, with the person.
- Write down every prompt, and the macOS version. Look for: Open Anyway again after an update; a request to manage apps; folder access being asked for again, because macOS may not see a new ad-hoc build as the same app.
- Never remove the mark macOS puts on downloads to get past a warning.

**Done when:** there is a yes or no, with what the person would see. After a no, UPDATE keeps opening the release page, and 10.6 and 10.7 aren't built.

## Job 10.6: Prove a download is ours

**Needs:** 10.5. **Files:** `.github/workflows/release.yml`, `scripts/sign-release.mjs`, `electron/release-check.ts` and tests

A checksum beside the download isn't enough: whoever can replace one can replace the other.

**Build**
- The release job signs a list with the version, file names and SHA-256 sums, using an Ed25519 key. The private key is a GitHub Actions secret. The public key is in the app.
- The release also carries a zip of each macOS build.
- `checkRelease` tests the signature with Node's `crypto`, then that the version is newer, then the sum, all before anything is unpacked.
- Write down what happens if the key is lost (people install one version by hand) or leaks (whoever has it, and can publish here, can ship an update).

**Tests**
- A changed file, a changed list, an older version, a missing signature and one from another key are each refused, and the download is deleted.

**Done when:** tests pass, and a release candidate passes its own check.

## Job 10.7: Replace the app and open it again

**Needs:** 10.6. **Files:** `electron/app-update.ts`, `scripts/replace-app.*` and tests, `src/screens/Settings/About.tsx`

**Build**
- UPDATE downloads the file for this computer. Its address comes from the version number and a fixed pattern, never from the text of the release.
- After the check, a script waits for Operator to close, moves the old app aside, puts the new one in its place and opens it. If that fails, the old one goes back.
- It stops with a message when the app's folder can't be written to, or when the app runs from the disk image.
- It runs only when the button is pressed.

**Tests**
- A full disk, a folder that can't be written to, and a new version with files missing each leave the old app working.
- Pressing twice starts one update.

**Done when:** a release candidate updates itself to the next one on a real Mac.

## Task 10.8: Add the signing key (person)

**Needs:** 10.5. Add the private key as a secret in the repository's settings. 10.6 gives the steps.
