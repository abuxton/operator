<!-- Written by `npm run docs:rain`. The marks and their words come from the app, and the rest from scripts/rain-docs.mjs. Don't edit it here. -->

# How to read the rain

![The home screen, with invented sessions of four agents](pictures/rain.png)

Each group of five columns is one session. The mark on top of a column says what the column is about. The name under the group is the session's.

Point at a group, or go to it with the arrow keys, and Operator spells it out in words. A click shows the block layout, MONITORS, and a click there opens the session.

## The five columns

They stand in a different order for each session. To have the agent first in all of them, choose AGENT FIRST under SETTINGS, Effects.

### Agent

Each agent has a letter and a colour of its own. You can change the colours, or have icons instead of letters, in SETTINGS.

| Letter | Icon | Agent |
|---|---|---|
| **A** | <img src="pictures/marks/agent-apple.svg" width="28" alt=""> | Apple's model |
| **C** | <img src="pictures/marks/agent-claude.svg" width="28" alt=""> | Claude |
| **X** | <img src="pictures/marks/agent-codex.svg" width="28" alt=""> | Codex |
| **G** | <img src="pictures/marks/agent-copilot.svg" width="28" alt=""> | GitHub Copilot |
| **K** | <img src="pictures/marks/agent-grok.svg" width="28" alt=""> | Grok |
| **O** | <img src="pictures/marks/agent-ollama.svg" width="28" alt=""> | Ollama |
| **N** | <img src="pictures/marks/agent-opencode.svg" width="28" alt=""> | OpenCode |
| **P** | <img src="pictures/marks/agent-pi.svg" width="28" alt=""> | Pi |

### Where it runs

| Mark | What it means |
|---|---|
| <img src="pictures/marks/terminal.svg" width="28" alt=""> | Terminal |
| <img src="pictures/marks/desktop.svg" width="28" alt=""> | Desktop app |
| <img src="pictures/marks/editor.svg" width="28" alt=""> | Editor |
| <img src="pictures/marks/cloud.svg" width="28" alt=""> | Cloud |
| <img src="pictures/marks/server.svg" width="28" alt=""> | In the background |
| <img src="pictures/marks/unknown.svg" width="28" alt=""> | Not known |

### State

| Mark | What it means |
|---|---|
| <img src="pictures/marks/waiting.svg" width="28" alt=""> | Waiting for you. A question or a permission. This is the white rabbit |
| <img src="pictures/marks/working.svg" width="28" alt=""> | Working |
| <img src="pictures/marks/idle.svg" width="28" alt=""> | Idle. Its turn is done |
| <img src="pictures/marks/ended.svg" width="28" alt=""> | Ended |
| <img src="pictures/marks/unknown.svg" width="28" alt=""> | Not known |

### What it's doing

| Mark | What it means |
|---|---|
| <img src="pictures/marks/reading.svg" width="28" alt=""> | Reading |
| <img src="pictures/marks/editing.svg" width="28" alt=""> | Editing |
| <img src="pictures/marks/running.svg" width="28" alt=""> | Running a command |
| <img src="pictures/marks/thinking.svg" width="28" alt=""> | Thinking |
| <img src="pictures/marks/helpers.svg" width="28" alt=""> | Subagents at work |
| <img src="pictures/marks/tool.svg" width="28" alt=""> | Using another tool |
| <img src="pictures/marks/nothing.svg" width="28" alt=""> | Nothing now |
| <img src="pictures/marks/unknown.svg" width="28" alt=""> | Not known |

### Context

How much of the model's context is used. A fuller cup is a fuller context.

| Mark | What it means |
|---|---|
| <img src="pictures/marks/roomy.svg" width="28" alt=""> | Plenty of room |
| <img src="pictures/marks/half.svg" width="28" alt=""> | Over half full |
| <img src="pictures/marks/full.svg" width="28" alt=""> | Nearly full |
| <img src="pictures/marks/unknown.svg" width="28" alt=""> | Not known |

"Not known" means that the agent doesn't say. [Which agents it can watch](supported-agents.md) says what each one leaves out.

## The white rabbit

A white, upside-down R hops down through the columns of a session that can't go on without you, because it asked a question or needs a permission. It doesn't come for a session that has only finished its turn. Press `r` to jump to the next one.

## How it falls

| | |
|---|---|
| **Full-page rain** | Where it opens, and it falls until you click it or press Enter or an arrow key. Every session has columns in it, in its agent’s colour. A white R that hops is a session that waits for you. Accessible mode has no full page. |
| **A group of columns** | One session. Each column has its own mark on top, and pointing at the group spells them out. |
| **Speed** | Fast is working now. Slow is waiting or idle, and a drizzle has ended. |
| **Brightness** | Bright did something just now. It fades the longer a session is quiet. |
| **Length** | What it’s doing gets longer with more tool calls, and the context column with how much of it is used. The others don’t change. |
| **The dim rain behind** | Only fills the space. Background rain in Settings changes how much there is. |

The falling characters themselves mean nothing. They are there for the look.

## Help inside the app

![The help panel beside the rain](pictures/help.png)

Press `?` or `h`, or choose HELP in the sidebar. The panel opens beside the screen you are on, so you can try things while you read. It has:

- the keys that work on this screen, and everywhere
- on RAIN, the controls for the layout and your other screens, and all the marks above
- what the screen shows, in plain words

Press `Esc` to close it. [Keyboard](keyboard.md) has every key on one page.
