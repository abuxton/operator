# 10: Installers and updates

**Needs:** 04. Best finished after 05 to 09 and 18 to 20, for the first public release. **Spec:** sections 3, 8.

## Outcome

Pushing a version tag publishes installers for macOS and Windows that open and work, and the app says when a newer version is out.

## Approach

Reuse gridwatch's release workflow, with its fix for macOS builds that claimed to be damaged (gridwatch PR #48, still open on 2026-12-31).

## Out of scope

App stores. Linux installers. Installing updates automatically, until 10.1 is decided: adam wants it, but [macOS only lets a signed app replace itself](https://electronjs.org/docs/latest/api/auto-updater). With signing, it becomes a job after 10.2: updates installed automatically or on request, by a setting. It would need `electron-updater`, a new library that adam has to agree to, and a zip of each macOS build beside the DMG.

## Task 10.1: Choose how macOS builds are signed (person)

- **Ad-hoc (default):** free. People have to use Open Anyway the first time.
- **Notarised:** no warning, and the app can update itself. Needs a paid Apple Developer account and its secrets in the repository.

Job 10.2 goes ahead with ad-hoc unless told otherwise.

## Job 10.2: Package and publish

**Files:** `electron-builder.json5`, `build/`, `.github/workflows/{release,codeql}.yml`, `README.md`

**Build**
- Extend the minimal electron-builder config from 02 with gridwatch's `electron-builder.json5`, app id `com.abuxton.operator` and `mac.identity: "-"`. Mac arm64 and x64 DMG, Windows x64 and arm64 NSIS. Artifacts named `Operator-<platform>-<version>-<arch>`.
- An original icon: a green-on-black glyph column.
- `demo` is left out of release builds. `claude` and `copilot` are included, and utility processes can load them.
- Releases follow the gitflow table in `docs/plans/README.md`: a `release/<version>` branch, merged into `main`, tagged there, then merged back into `develop`. Release candidates are tagged on the release branch.
- The release job stops if the tag and the `package.json` version differ.
- README: what it is, screenshots made with demo data, install steps, privacy (what is read, what is sent), and credit to gridwatch.

**Checks**
- `codesign --verify --deep --strict` passes on the built Mac app.
- The packaged app starts on macOS and Windows runners and lists sessions from a fixture home folder.
- `THIRD_PARTY_NOTICES.md` and the font licence are inside the package.

**Done when:** a `v0.1.0-rc.1` tag gives a draft release whose Mac build opens on a real machine.

## Job 10.3: Version tag and update notice

adam asked for a version tag in the left column, and for the app to update when it finds a new release (2026-12-31).

**Files:** `electron/{updates,build-info}.ts`, `core/version.ts`, tests, `src/shell/`, `src/screens/Settings/About.tsx`

**Build**
- The version is a tag at the bottom of the sidebar. It leads to SETTINGS, About. In a clone, it also shows the commit and branch.
- On start, and then daily, ask GitHub for the latest release of `abuxton/operator`. Response capped at 1 MB, 10-second limit. When there is a newer one, the tag says so, and About links to the release page. There is no banner to dismiss.
- The setting `checkForUpdates`, on by default, turns the check off.

**Tests**
- `isNewer('0.10.0', '0.9.0')` is true. `isNewer('1.0.0-rc.1', '1.0.0')` is false. Junk is false.
- Offline or rate-limited: no notice and no error.
- A release URL outside `https://github.com/abuxton/operator/` is ignored.

**Done when:** tests pass.

## Task 10.4: Publish (person)

Try the draft release on your own machine, then publish it.
