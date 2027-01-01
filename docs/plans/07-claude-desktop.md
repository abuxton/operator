# 07: Claude desktop plugin

**Needs:** 04. **Spec:** sections 4.4 (`annotate`), 4.5.

## Outcome

Sessions started from the Claude desktop app are marked DESKTOP, with PROJECT or CHAT, and have readable titles. The platform can be switched off without affecting CLI sessions.

## Approach

The desktop app's sessions are ordinary transcripts in the CLI's folder, plus small JSON files that describe them. So this is an `annotate` platform in the same package. It reads project names from the app's local database with gridwatch's decoder, which is already tested. Everything is read-only.

## Out of scope

Recording project messages and the command line tool, both on the "later" list. Windows: the plugin declares `os: ['darwin']`, because gridwatch only verified macOS.

## Job 7.1: Port the desktop readers

**Files:** `plugins/claude/lib/desktop/{leveldb,sessions,projects}.ts` and tests

**Build**
- From gridwatch `electron/claude-desktop.ts`: `readDesktopSessions`, `parseDesktopSession`, `projectSessionTitle`, `readProjects`, and the LevelDB and Snappy code they need. Leave out the IndexedDB messages code.
- Split the file by purpose. Bring the tests that apply.

**Tests**
- The ported tests pass.
- A truncated LevelDB file gives no projects and doesn't throw.
- Nothing in the folder is created, locked or changed by a read.

**Done when:** tests pass.

## Job 7.2: `claude/desktop`

**Needs:** 7.1. **Files:** `plugins/claude/{desktop.ts,operator.plugin.json,index.ts}` and tests

**Build**
- `annotate(nativeIds)` returns badges `['DESKTOP', 'PROJECT']` or `['DESKTOP', 'CHAT']`, and a title from the app or, failing that, from `projectSessionTitle` with the session's first prompt. The first prompt comes from the package's shared parse cache; if the CLI platform is off, there is no first prompt and no fallback title.
- The CLI platform already gives DESKTOP to a transcript whose `entrypoint` says so. Return the same word: the merge keeps one. This platform adds it for older transcripts, which don't say.
- Project names are read again only when the database files change.
- Not installed: `available: false` with `problem: 'not-installed'` and where it looked.

**Tests**
- The contract test kit passes.
- An id the app doesn't know is absent from the result, unless a project started it: then it gets PROJECT without DESKTOP.
- The app's title doesn't replace the transcript's own title, checked through `mergeSessions`.
- A session that both platforms call DESKTOP shows it once.
- Turning `claude/desktop` off removes PROJECT and CHAT, and leaves the sessions. DESKTOP stays where the transcript itself says so.

**Done when:** the only files changed are in `plugins/claude/`, and a real desktop session shows its badge.
