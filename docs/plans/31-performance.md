# 31: Faster and simpler

**Needs:** 15. **Spec:** sections 3, 4 and 5.7. **Issue:** #84.

## Outcome

Operator can stay open all day, on several screens, without being noticed by the computer. Its code stays easy to change as more agents are added. How it looks and works doesn't change.

## Approach

Reviewed on 2027-01-02 against `develop` at `3561a51`. The ticket still held up. These figures come from a cloud container with four cores and no graphics card, with 600 invented Claude Code sessions (560 MB, the largest 60 MB, three of them running) and one window of 1440 by 900. On a Mac the graphics card draws the rain, so its share there is smaller and has to be measured there.

| What | Cost | Worth changing? |
|---|---|---|
| The falling rain, 12 sessions | About 75% of a core for the window and 14% for its graphics process, all the time | Yes, job 31.1 |
| The same screen, still | 2% and 1% | No |
| A scan when nothing changed | 0.06 s every 10 s | No |
| A scan when the 60 MB session grew | 0.35 s every 10 s, because the whole file is read again | Job 31.3, if real sessions are large |
| Checking, merging and comparing 600 sessions in the main process | About 0.05 s every 10 s | No |
| The first scan | 3 s, behind the start-up | No |

Only about a tenth of the rain's time was Operator's own code. The rest was the copying of characters, about 2,100 for each frame.

Almost nothing in the code is unused. What is repeated is in the plugins: each that reads session files has its own copy of the same helpers.

## Out of scope

Anything that changes how the rain looks, and the plugin contract.

## Job 31.1: Copy only what there is of a character

**Files:** `src/rain/ink.ts` and test, `src/rain/draw.ts`

Each character is kept with room around it for its glow, and all of that room was copied each time. `src/rain/ink.ts` finds the part that isn't empty. Only that is copied, 35% of the area at the normal glow.

**Done when:** every character looks the same as before, at several sizes and glows, and the window's share is lower. In the container it went from about 75% to about 60%. No channel of any pixel differed by more than 12 of 255, and only on the edges of some characters.

## Job 31.2: One set of file helpers for the plugins

`core/session-files.ts` takes what the Claude and Copilot plugins each have a copy of: reading line by line, doing a few at a time, remembering what a file said until it changes, whether a program still runs, and whether the agent's folder is there. The contract stays as it is.

The plugins for Codex and Grok (tickets 27 and 28) were written beside this with copies of their own, and moved to it afterwards, with reading only what is new (31.3).

**Done when:** both plugins use it, their tests pass unchanged, and the guide points a new plugin to it.

## Job 31.3: Read only what is new

A session that is being written is read from where the last scan stopped. It is read whole again if it got shorter or its earlier part changed.

Only if a Mac's own sessions are large enough for it to matter.

On adam's Mac there are 330 Claude Code files of 1.4 GB together, 12 of them over 20 MB and the largest 265 MB, so this job was done.

## Task 31.4: Measure on a Mac

Processor use of every Operator process with the rain falling, on one screen and on all, and with the window hidden. Memory after a day. The number and sizes of the session files.

Measured on 2027-01-02 on adam's Mac, before job 31.1, with 11 sessions. The figures are shares of one core for all processes together.

| What | Cost |
|---|---|
| Unlocked, one window of 1200 by 750 at 120 Hz | 16.6% |
| Unlocked, with a wall of 2560 by 1440 as well | 26.1% |
| Unlocked, window hidden | 0.7% |
| Locked with the screens off, window left open | 23.5% |
| Locked with the screens off, then hidden | 22.9% |

After job 31.1, on the same Mac with 11 sessions, other merged changes included: 12.6% with one window, 18.3% with a wall as well, 1.2% when fully covered, 0.5% hidden. So the rain needs no more work.

On the packaged 0.1.3 candidate, the same day, the window was there 0.38 to 0.43 seconds after the start, in six repeated starts. A cold start wasn't measured. With all ten agents the graphics process used 7 to 8% of a core with 176 real sessions, and 13 to 14% with 200 on the screen. All processes together held 544 MB after 1.5 minutes.

Still to measure: a window that is open when the Mac locks, the cost of a frame in the rain lab, and memory after a day.

## Job 31.5: Rest while the computer is locked

**Files:** `electron/away.ts`, `electron/screen-lock.ts` and tests, `src/rain/rest.ts`, `src/rain/loop.ts` and test, `e2e/away.spec.ts`

Behind the lock the page still counts as visible, so the rain went on falling with the screens off. The main process hears from the system when the screen is locked and unlocked, and tells each window. The one loop that moves everything then stops, and goes on from where it was. Sessions are read every 30 seconds for the menu bar icon, as when no window shows, and once more at the unlocking. Someone who uses a window ends the rest too, in case the unlocking was missed.

The system only says what changes, so an Operator that was started behind the lock went on drawing, as after an update on adam's Mac: 18 to 20% of a core. Electron's `getSystemIdleState` doesn't help, because on a Mac it only repeats the notices that came since the start. `electron/screen-lock.ts` therefore asks `ioreg` once at the start, and again when a window gets the focus while Operator thinks the Mac is locked.

A computer that sleeps needs nothing, because nothing runs then. Screens that go off without the lock aren't noticed: the system doesn't say so.

**Done when:** nothing is drawn while the computer is locked, and the rain falls again after.

## Job 31.6: The rain stays fast with many agents

**Files:** `src/rain/draw.ts` and test

Each agent's colour makes the picture that holds every character taller. With nine colours it is 34 MB, and the rain on GitHub's Mac fell from 57 frames a second to 5. OpenCode, the eighth agent there with the demo, brought the ninth colour. With eight colours, or with the same characters in smaller pictures, it stayed at 52 to 58, also with sixteen colours (measured on 2027-01-02). Each picture now holds four colours.

adam's Mac has the same limit. There the rain kept its 30 frames a second, and the cost showed only in the graphics process, so measure that one and not the frame rate. Shares of one core, with the demo's 24 sessions in a window of 1200 by 750:

| Colours | In one picture | Four in each |
|---|---|---|
| 8 | 6 to 7% | |
| 9 | 100 to 119% | 6.5 to 6.7% |
| 10 | 100 to 119% | 7% |

An agent that is gone keeps its place in the order, so that it has the same colour when it comes back. Its characters are drawn too, which costs about 4 MB of memory and no speed.

**Done when:** no picture is larger than `MOST_PIXELS`, and with every plugin the rain is as fast on GitHub's Mac as before.
