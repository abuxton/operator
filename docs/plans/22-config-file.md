# 22: One config file, and a map of every default

**Needs:** 04, 05. **Spec:** section 5.9.

## Outcome

Everything a person can set in Operator is in one file they can open, edit, copy to another computer or keep with their dotfiles. A second file beside it lists every setting with its default and what it does. Edits show at once, and a mistake never costs them the rest of their settings.

## Approach

Today `settings.json` mixes what the person chose with what the app remembers, such as which screens have a wall, and `plugins.json` holds the rest. Both sit in the app's data folder. This splits them by who writes them: `config.json` is the person's, `state.json` is the app's.

`core/settings.ts` already has `DEFAULT_SETTINGS` and a schema. They become one map with a default, a schema and a sentence for each setting. The app's defaults, the defaults file, the editor hints and the docs page are all made from that map, so they can't disagree.

`config.json` holds only what the person changed. A setting they never touched follows the app's default, even when a later version changes it.

The file is plain JSON, so it needs no new library. JSON has no comments, so the explanations are in the defaults file, and in editors that read `$schema`.

## Out of scope

Syncing between computers, profiles, a config per project, and settings from the command line. Tags, notes, pins and renames stay in `meta/`. Secrets never go in this file: a plugin that needs one has to keep it in the system's keychain.

## Job 22.1: The map

**Files:** `core/{settings,config}.ts` and tests, `scripts/config-docs.ts`, `docs/configuration.md`, `README.md`, `CLAUDE.md`

**Build**
- Start after the live rain has merged, and use the setting names it lands with, including the one for endless rain or a timeout and `rainGlyphs`.
- `core/config.ts` exports `CONFIG: { [K in keyof Config]: { schema: ZodType<Config[K]>; default: Config[K]; about: string } }`. `Config` is `Settings` without `agentOrder`, `rainLayout` and `walls`, which become `State`. `DEFAULT_SETTINGS` is worked out from the map. `Settings` stays `Config & State`, so screens don't change.
- `readConfig(raw: unknown): { config: Config; problems: ConfigProblem[] }`, where `ConfigProblem` is `{ name: string; kind: 'wrong' | 'unknown'; expected?: string; using?: unknown }`. A wrong value falls back to its own default. An accent or background that is wrong still resets both, because they are chosen together. One that is only missing takes its default.
- `configSchema(plugins: PluginManifest[])` and `configDefaults(plugins: PluginManifest[])` return the JSON Schema, with each `about` as its description, and the defaults map: `{ "rainSpeed": { "default": 100, "allowed": "20 to 220", "about": "…" } }`. Both include `plugins` (below), from each manifest's `settings`. Use zod's own JSON Schema output.
- `docs/configuration.md` is a table of name, default, allowed values and `about`, written by `scripts/config-docs.ts`. `lint` fails if it is out of date. The README links to it.
- `CLAUDE.md` gets "Adding a setting": add one entry to `CONFIG`, then run the script.

Plugins have one entry in the file, and agent names come only from the person's file or the manifests, never from `core`:

```json
{
  "$schema": "./config.schema.json",
  "accent": "#ffb000",
  "rainSpeed": 140,
  "plugins": {
    "off": ["demo.cli"],
    "settings": { "demo.cli": { "folder": "/somewhere/else" } }
  }
}
```

**Tests**
- An empty object gives every default and no problems.
- Every entry's default passes its own schema, and every `about` is a sentence.
- `rainSpeed: "fast"` gives the default for `rainSpeed`, one problem that names the allowed range, and leaves the other settings alone.
- `rainSpede: 140` is reported as unknown and changes nothing.
- Only `accent` set: the accent is used, with the default background.
- An app setting such as `walls` in `config.json` is reported as unknown.

**Done when:** tests pass, and nothing in the app looks or behaves differently.

## Job 22.2: The files

**Needs:** 22.1. **Files:** `electron/{config-store,config-path,state-store,migrate-settings}.ts` and tests, `electron/{main,plugin-setup,plugin-settings,settings-store}.ts`, `e2e/app.ts`

**Build**
- `configDir({ platform, env, home, userData, isolated }): string`, a pure function:

| Where | Folder |
|---|---|
| `OPERATOR_CONFIG_DIR` is set | That folder |
| Started with `--user-data-dir`, as the window tests are | `<userData>/config`, so a test never touches the person's own file |
| macOS and Linux | `$XDG_CONFIG_HOME/operator`, or `~/.config/operator` |
| Windows | `%APPDATA%\Operator` |

- The folder holds `config.json`, which the person owns, and `config.defaults.json` and `config.schema.json`, which Operator rewrites at start-up when they differ. `config.defaults.json` says in a first `"//"` entry that edits to it do nothing.
- On first start `config.json` is created with only `$schema`. `state.json` goes in the app's data folder.
- On Windows the app's data folder may be the same folder. The names don't clash, so that is fine.
- `openConfig(dir)` returns `{ get, set(patch), reset(name), problems, onChange, close }`. It watches the folder, not the file, because editors save by replacing the file. It waits 150 ms for writes to settle, and does nothing when the contents are what it last read or wrote.
- `set` reads the file again first, then changes only the named keys. Hand edits, key order and unknown keys survive. If `config.json` is a link, write to the file it points at and watch that folder too.
- While the file isn't valid JSON, the last good values stay in use, or the defaults at start-up. `set` refuses with the reason, and never writes over the file. This replaces the `.invalid.json` copy for this file.
- An edit in the file takes the same path as one in Settings: one function applies the change, whoever made it. Colours, scale and rain change live. A plugin switched on or off, or given new settings, is started, stopped or restarted, and only that one.
- Moving over: when `config.json` doesn't exist and the old files do, copy across what differs from the defaults, write `state.json`, then rename the old files to `settings.old.json` and `plugins.old.json`. If any step fails, the old files stay and the next start tries again.

**Tests**
- Each row of the folder table.
- A change to `accent` in the file reaches a listener once, including when the editor writes a temporary file and renames it.
- Our own save causes no second change.
- A hand edit made between two saves from Settings is still there after the second.
- Half a file, then the whole one: no default ever shows in between.
- Broken JSON at start-up gives the defaults, a problem with the line number, and an untouched file. `set` is refused until it is fixed.
- A linked `config.json` is still a link after a save.
- A read-only file: the app starts and works, and a save says why it failed.
- Two edits to one plugin's settings within the wait restart it once. Another plugin's process id doesn't change.
- Moving over keeps the colours, the switched-off plugins, their folders and the walls. A move that fails half-way loses nothing.
- Deleting `config.json` while the app runs goes back to the defaults, and the old settings don't return at the next start.

**Done when:** tests pass, and saving the file in an editor recolours the running app.

## Job 22.3: In Settings

**Needs:** 22.2. **Files:** `src/screens/Settings/{ConfigFile,Settings}.tsx` and tests, `core/api.ts`, `electron/main.ts`, `e2e/config.spec.ts`

**Build**
- Settings gets a section, CONFIG FILE: where the file is, OPEN FILE, SHOW DEFAULTS, and RESET EVERYTHING. The reset asks first, and keeps the old file as `config.backup.json`.
- `OperatorApi` gains `config.status()`, `config.open(which: 'config' | 'defaults')` and `config.reset()`. The window never sends a path.
- Problems are listed there in words, and a line at the top of Settings links to them. The rest of the app carries on.

| Problem | Says |
|---|---|
| Not valid JSON | "config.json has a mistake on line 7, so your last good settings are in use. Fix it to save changes here." At start-up it says the defaults are in use. |
| A wrong value | "rainSpeed is \"fast\". It takes a number from 20 to 220, so 100 is in use." |
| An unknown name | "Operator has no setting called rainSpede." |
| Can't be written | "config.json can't be changed, so settings are read-only." |

- While the file can't be saved, the controls are disabled and say why.

**Tests**
- Each of the four problems shows its words, and goes away once the file is right.
- Playwright: change the accent in the file and see it in the window; change it in Settings and see it in the file.
- Reset leaves a backup with the old contents.

**Done when:** tests pass.

## Task 22.4: Try it on a real computer (person)

**Needs:** 22.3.

Open the file from Settings, change a colour and save. Then make a mistake on purpose.

**Done when:** adam is happy with where the file is, what it's called and what it says when something is wrong.
