# 10: Installers and updates

**Needs:** 04. Best finished after 05 to 09 and 18 to 20, for the first public release. **Spec:** sections 3, 8.

## Outcome

Pushing a version tag publishes installers for macOS and Windows that open and work, and the app says when a newer version is out.

## Approach

Reuse gridwatch's release workflow, with its fix for macOS builds that claimed to be damaged (gridwatch PR #48, still open on 2026-12-31).

## Out of scope

App stores. Linux installers. Updates that install without the person pressing a button.

## Task 10.1: Choose how macOS builds are signed (person)

Decided on 2026-12-31: **ad-hoc**, which needs no registered Apple developer account **[adam]**. It is free, and people have to use Open Anyway the first time. Notarising would remove that warning and allow Electron's own updater. It can be added later.

## Job 10.2: Package and publish

**Files:** `electron-builder.json5`, `build/`, `.github/workflows/{release,codeql}.yml`, `README.md`

**Build**
- Extend the minimal electron-builder config from 02 with gridwatch's `electron-builder.json5`, app id `com.abuxton.operator` and `mac.identity: "-"`. Mac arm64 and x64 DMG, Windows x64 and arm64 NSIS. Artifacts named `Operator-<platform>-<version>-<arch>`.
- An original icon: a green-on-black glyph column.
- `demo` is left out of release builds. Every other plugin is included, with `plugins/support.json`, and utility processes can load them.
- Releases follow the gitflow table in `docs/plans/README.md`: a `release/<version>` branch, merged into `main`, tagged there, then merged back into `develop`. Release candidates are tagged on the release branch.
- The release job stops if the tag and the `package.json` version differ.
- README: what it is, screenshots made with demo data, install steps, privacy (what is read, what is sent), and credit to gridwatch.

**Checks**
- `codesign --verify --deep --strict` passes on the built Mac app.
- The packaged app starts on macOS and Windows runners and lists sessions from a fixture home folder.
- `THIRD_PARTY_NOTICES.md` and the font licence are inside the package.

**Done when:** a `v0.1.0-rc.1` tag gives a draft release whose Mac build opens on a real machine.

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

## Task 10.4: Publish (person)

Try the draft release on your own machine, then publish it.

## Updating an installed app

Jobs 10.5 to 10.7 come after the first release, and are a proposal that adam hasn't reviewed. Without an Apple account, Electron's own updater can't be used on macOS, so Operator would replace itself with a small script of its own, as it does for a clone. Nobody has confirmed yet that macOS allows this.

## Job 10.5: Try it on a Mac first

**Needs:** 10.2. **Files:** `docs/research/self-update.md`

**Build**
- Make two ad-hoc signed builds. Let the first download the second, close, be replaced by a script and open again. Do it on a real Mac, with the person.
- Write down every prompt, and the macOS version. Look for: Open Anyway again after an update; a request to manage apps; folder access being asked for again, because macOS may not see a new ad-hoc build as the same app.
- Never remove the mark macOS puts on downloads to get past a warning.
- Windows: try running the new installer from the app, and note what SmartScreen says.

**Done when:** each system has a yes or no, with what the person would see. After a no, UPDATE keeps opening the release page there, and 10.6 and 10.7 leave that system out.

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
