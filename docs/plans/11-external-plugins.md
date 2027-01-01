# 11: Plugins from outside the app

**Needs:** 06. **Spec:** sections 4.2, 4.3, 4.6.

## Outcome

Someone can write a plugin for another agent from the guide alone, put it in a folder, and use it without building Operator.

## Approach

External packages use the same manifest, process and contract as bundled ones. The difference is trust. A plugin runs with the person's full access to files and network, and Operator can't prevent that, so nothing external runs until the person has seen what it is and turned it on.

Values added to the contract after version 1 began, such as the `chat` kind, make an older Operator count those sessions as unreadable. That is harmless while every plugin ships with the app. Decide here how an outside plugin says which Operator version it needs.

## Out of scope

A marketplace. Automatic plugin updates. A real sandbox. Plugins that draw their own UI.

## Job 11.1: Find and trust external packages

**Files:** `electron/plugins/{discover,trust}.ts` and tests, `src/screens/Plugins/`

**Build**
- Look in `<userData>/plugins/<id>/`. Bundled packages win when ids clash.
- New packages are off. Turning one on shows its name, version, folder and declared access, and: "This plugin can read and change any file you can, and use the network. Operator can't restrict it. Only turn on plugins you trust."
- A plugin no longer inherits the app's whole environment. It gets a short fixed list and what it names in `access.env` (23.1), shown with its declared access. Job 12.3 describes it. Skip this if that is done.
- Trust is stored with a SHA-256 of the package's files. If they change, it is switched off and asks again.
- Buttons: OPEN PLUGINS FOLDER and RESCAN.
- Symlinked packages are allowed only with `OPERATOR_PLUGIN_DEV=1`, which also skips the hash check and restarts the plugin when its files change.

**Tests**
- An untrusted package's code never runs: a fixture that writes a file on load leaves no file.
- A plugin that prints its environment doesn't have a variable it never named. The bundled plugins still find theirs.
- Changing one byte turns it off.
- `main` pointing outside its folder, including through a symlink, is refused.
- An id clash with a bundled package is refused with a reason.

**Done when:** tests pass, and a package can be added, trusted, changed and trusted again without a restart.

## Job 11.2: Author's guide and template

**Needs:** 11.1. **Files:** `docs/plugins/{guide,reference,outside}.md`, `examples/plugin-template/`, `core/contract/`

**Build**
- A template with a manifest, a `scan`, one fixture, the contract test kit and a single-file build. It has no dependency on the Operator repo beyond a published or copied `contract` module; choose the simpler and say why.
- Start from the template, guide and reference of job 23.4, which cover plugins in this repository. This job adds what is different from outside it. A package without a document still works, and its page says so.
- A guide from an empty folder to sessions on screen, and a reference for every method, including `threads`, the skill methods, and the rules on `status` and masking secrets.
- How a platform joins an agent from another package.

**Done when:** the template passes the kit in CI from a clean checkout.

## Task 11.3: Try the guide (person)

Pick an agent you use that Operator doesn't cover, and have an agent build its plugin from the guide alone. Every place it gets stuck is a fault in the guide.
