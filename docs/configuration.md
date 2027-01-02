<!-- Written by `npm run docs:config` from core/config.ts. Don't edit it here. -->

# Configuration

Everything you can set in Operator is in one file, `config.json`. Settings has a button that opens it. Save the file and the running app follows.

| System | Folder |
|---|---|
| macOS and Linux | `~/.config/operator/`, or `$XDG_CONFIG_HOME/operator/` |
| Windows | `%APPDATA%\Operator\` |

Set `OPERATOR_CONFIG_DIR` to use another folder. An app opened from the Dock or a menu doesn't see variables set in your shell, so Settings shows the folder it is using.

The file only needs what you want to change:

```json
{
  "$schema": "./config.schema.json",
  "accent": "#ffb000",
  "rainSpeed": 140,
  "plugins": {
    "off": ["an-agent/desktop"],
    "settings": { "an-agent/cli": { "folder": "~/somewhere/else" } }
  }
}
```

Beside it, Operator writes `config.defaults.json`, which lists every setting your version has, and `config.schema.json`, which gives explanations in editors that read `$schema`. A setting with a wrong value uses its default, and Settings says so. While the file isn't valid JSON, your last good settings stay in use and Operator doesn't write to it.

Don't put passwords or keys in this file.

## Settings

| Name | Default | Takes | What it does |
|---|---|---|---|
| `accessible` | `"system"` | "system", "on" or "off" | Accessible mode: rain that falls once and then stands still, stronger colours and lines, larger targets, and figures beside the charts. "system" switches it on while the computer asks for more contrast. |
| `accent` | `"#00ff41"` | a colour such as "#ffb000" | The main colour. Every other shade is worked out from it and the background. |
| `background` | `"#030a05"` | a colour such as "#ffb000" | The colour behind everything. A light one works too. |
| `agentColors` | `{}` | names in { }, each with a colour such as "#ffb000" | Colours for single agents, by agent id. The others follow the accent. |
| `glow` | `60` | a number from 0 to 100 | How much bright text and rain glow, in percent. A light background has no glow. |
| `rainGlyphs` | `"katakana"` | "katakana" or "switchboard" | The characters that fall. |
| `agentIcons` | `false` | true or false | Shows each agent by its icon instead of its letter. An agent without an icon keeps its letter. |
| `columnOrder` | `"random"` | "random" or "agent-first" | The order of the five columns of a session in the rain: random for each session, or the agent first in all of them. |
| `rainSpeed` | `100` | a number from 20 to 220 | How fast the rain falls, in percent. |
| `rainDensity` | `100` | a number from 60 to 160 | How close together the streams are, in percent. |
| `rainFill` | `100` | a number from 0 to 150 | How much quiet rain fills the space around the sessions, in percent. 0 is none. |
| `scanlines` | `true` | true or false | Draws the faint lines of an old monitor over the window. |
| `rain` | `true` | true or false | Whether the rain moves at all. |
| `rainSettles` | `false` | true or false | Whether the home screen settles into Monitors by itself, instead of falling until you press it. |
| `rainSettleAfter` | `6` | a number from 1 to 3600 | After how many seconds it settles, when rainSettles is true. |
| `rainHours` | `24` | a number from 1 to 168 | The home screen shows sessions that were active in this many hours. |
| `scale` | `1` | a number from 0.8 to 2 | The size of everything in the window, text included. 1 is normal. |
| `fontSize` | `15` | a number from 12 to 20 | The size of text alone, in pixels. Headings and small print keep their proportion to it. |
| `density` | `"default"` | "compact", "default" or "comfortable" | How much room each row takes. |
| `showCost` | `true` | true or false | Whether to show what sessions cost. |
| `singleKeys` | `true` | true or false | Whether single keys, such as ? for help and 1 for RAIN, do something. They never do while you type. |
| `menuBarIcon` | `true` | true or false | Whether Operator has an icon in the menu bar of a Mac, which shows when a session waits for you. With it, sessions are still read every 30 seconds while no window is open. |
| `menuBarNames` | `false` | true or false | Whether the menu of that icon shows the names of sessions, and not only their agent and where they run. |
| `surprises` | `true` | true or false | A few small surprises, for those who find them. They change nothing and send nothing. |
| `sound` | `true` | true or false | Whether Operator makes a sound as it starts, as a screen opens and as Downpour turns into Monitors. Accessible mode is silent. |
| `volume` | `60` | a number from 0 to 100 | How loud those sounds are, in percent. |
| `startAgent` | `"all"` | text in quotes | The agent that SESSIONS, TOKENS and ACTIVITY show first, by its id, or "all". An id that is not on this computer counts as "all". |
| `autoTags` | `[]` | a list in [ ], each one a full folder path, or one that starts with ~, and up to 30 tags of at most 50 characters, such as { "folder": "~/work", "tags": ["client"] } | Tags that sessions get from the folder they ran in, or any folder above it. Your own tags stay as they are. |
| `checkForUpdates` | `true` | true or false | Whether to ask GitHub once a day if there is a new version of Operator. |
| `npxPath` | `""` | the whole path of a program, or "" | Where `npx` is, which installs skills. Empty means that Operator looks for it. It comes with Node.js. |
| `plugins.off` | `[]` | a list in [ ], each one text in quotes | Ids of the agents and platforms that are switched off. |
| `plugins.settings` | `{}` | see each platform's settings under PLUGINS | Each platform's own settings, by platform id. |
