# 21: Our own start-up, error and confirmation art

**Needs:** 04, 05. **Spec:** sections 3, 5.3.

## Outcome

The start-up, errors, empty states and confirmations use Operator's own pictures and words. They still suit falling code on an old terminal, and none are taken from the film.

## Approach

The app is called Operator, so the art comes from telephone switchboards: jacks, cords, plugs, lamps and switches. Ticket 05 adds a switchboard set of rain characters as an option. The rain's default characters stay as they are **[adam]**. This ticket covers only the art around the rain.

## Out of scope

The rain's characters, RAIN's empty state and the demo plugin's names (05). The easter eggs (17). New screens or new behaviour.

## Job 21.1: Replace the borrowed pieces

**Files:** `src/ascii/{solids.ts,Boot.tsx,Capsules.tsx,Ascii.module.css}`, `src/ascii/art/error.txt`, `src/shell/ScreenBoundary.tsx`, `src/screens/Sessions/`, `src/lab/RainLab.tsx`, tests

**Build**
- Start-up: an old-school operator's cord switchboard **[adam]**, drawn as line art from the front, with plugs rising on their cords (`src/ascii/{cord-board.ts,Switchboard.tsx}`). It replaces the handset. Same rules: at most 2 s, once per launch, any key skips.
- Errors: a cord pulled out of its jack, with "This screen stopped working" and what to do next.
- SESSIONS with nothing in it: an empty jack, with each plugin's reason. Ticket 04 ships it with the `screen` solid and "No sessions yet". Once both have merged, change that solid to `jack` in `src/screens/Sessions/SessionsScreen.tsx`.
- Confirming something destructive: a large breaker switch, off. `Capsules` becomes `Confirm`. The two buttons keep their words, and CANCEL keeps the focus.
- New solids: `jack` and `breaker`. Remove `phone` and `capsules`.
- Test data uses plain invented names, not names from the film.

**Tests**
- The existing tests for start-up, confirmation and errors pass with only names changed.
- `check-style.mjs` passes on the new art.

**Done when:** each new piece is on the `/?rain-lab` page in every preset, and a search of `src`, `core`, `plugins` and `e2e` finds no name, line or prop from the film.

## Task 21.2: Judge it (person)

Does the switchboard feel right for start-up? Say which piece you would redraw.
