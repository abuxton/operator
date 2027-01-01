# Demo

Fills Operator with 24 invented sessions, so you can try it, take pictures of it or test it without showing your own work.

## What you see

- 24 sessions of a made-up agent, in every state, with invented titles, prompts, tokens and subagents.
- Four invented skills: two of its own, one in a project and one from a plugin. `chart-maker` has something of everything that a review points out.
- A source with three invented plugins. One can be installed, one would run a command, and one brings another with it. Any source that you name gives these.
- Some of them marked DESKTOP, to show how one client can add to the sessions of another.

Your real sessions show beside them, unless you switch those agents off in PLUGINS.

## How it works

The sessions are made when Operator starts, and nothing is behind them. The skills and the plugins are real files in the demo's own folder inside Operator's data, and no agent looks there. The settings are there to show what each kind of setting looks like.

Packaged copies of Operator leave this plugin out, so it only works from a clone.

<!-- facts -->
<!-- Written by `npm run docs:plugins` from operator.plugin.json. Change that, not this part. -->

### What to install

Nothing.

### Changes to your computer

For **Everything from Demo agent**:

- **OPERATOR\_DEMO=1**. The invented sessions stay away from your real ones until you ask for them. Without it, this plugin isn't loaded.

  Quit Operator, then start it from your clone with the variable in front. It counts for that run only.

  ```
  OPERATOR_DEMO=1 npm run dev
  ```

  To undo it: Quit Operator and start it without the variable. If you exported it in your shell, remove it there first.

  ```
  unset OPERATOR_DEMO
  ```

### Settings

They are in Operator, under PLUGINS.

| Setting | For | What it does | Default |
|---|---|---|---|
| Title prefix | Demo CLI | Put in front of every invented title. |  |
| Quiet | Demo CLI | No session is running. | Off |
| Unused folder | Demo CLI | Shows how a folder setting looks. |  |

### What it can't show

- Demo desktop: It only names sessions that the Demo CLI has.

### What it uses

- Runs: `node`. Copies and deletes the invented plugins, in the demo's own folder inside Operator's data and nowhere else.

<!-- /facts -->

## Your data

It reads nothing of yours and sends nothing. Operator doesn't add the demo's numbers to the daily ones it keeps. Tags and notes that you put on an invented session are saved in Operator's own folder, like any others.

## If something is wrong

- **The demo isn't in PLUGINS.** The variable has to be exactly `OPERATOR_DEMO=1`, in front of the command that starts Operator.
- **It is still there after you stopped using it.** The variable may be set in your shell. `echo $OPERATOR_DEMO` shows it, and `unset OPERATOR_DEMO` removes it.
