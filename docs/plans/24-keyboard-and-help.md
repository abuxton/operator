# 24: Keyboard control and a help panel

**Needs:** 05, with job 5.8. **Spec:** sections 5.2, 5.7, 5.11.

## Outcome

Press `?` or `h` on any screen and Operator says what you are looking at, what the marks mean and which keys work there. The screens have hot keys, and the rain can be steered without a mouse.

## Approach

adam asked for all three on 2027-01-01 **[adam]**: help behind `?` or `h`, starting with what the marks mean, hot keys for the tabs, and a way to steer Downpour from the keyboard. The rest here is **[call]**.

There is one list of keys, in `core/keys.ts`. The app acts on it, the panel shows it, and `docs/keyboard.md` is written from it, so help can't say something that isn't true.

Single letters are quick, but they can go wrong: someone is typing, a screen reader uses the same letter, or speech control "presses" a word. So they work only when nothing is being typed, and one setting turns them all off.

## Out of scope

Choosing your own keys. Any key that deletes, archives, clears or saves something. Keys that work while another app is in front.

## Job 24.1: One list of keys

**Files:** `core/keys.ts` and test, `core/config.ts`, `src/shell/{useKeys.ts,App.tsx}` and tests, `src/screens/Settings/`, `scripts/keyboard-docs.mjs`, `docs/keyboard.md`, `package.json`

**Build**
- Each entry has its keys, the screens it works on, and what it does in words.
- `1` to `6` open the screens in the order of the sidebar. Cmd or Ctrl with `1` to `6` keeps working, and always does.
- A single key does nothing while the focus is in a text field, a list of choices or anything else that takes typing, with Cmd, Ctrl or Alt held, while text is being composed, or while the key is held down. `?` needs Shift on many keyboards, so Shift alone is fine. Keys are matched by the character typed, not by their place on the keyboard.
- A setting, `singleKeys`, on by default, with a control in Settings. Off, only Cmd or Ctrl with a number, Tab, arrows within a focused part, Enter and Escape work. The help panel then opens by its button.
- `npm run docs:keys` writes `docs/keyboard.md`, and `lint` fails while it is out of date.

**Tests**
- No two entries use the same key on the same screen.
- Typing `h1?rm` in the session search, a note, and a plugin's setting changes only that text.
- With `singleKeys` off, none of them does anything, and Cmd or Ctrl with a number still works.

**Done when:** tests pass.

## Job 24.2: The help panel

**Needs:** 24.1. **Files:** `src/shell/Help.tsx` and test, `src/screens/Rain/`, `e2e/help.spec.ts`

**Build**
- `?` or `h` opens it over any screen, a wall included. The same key or Escape closes it, and the focus returns to where it was. Escape closes the panel first, and nothing behind it.
- A button that is always in sight opens it too, so nobody has to know a key to find the keys.
- From top to bottom: what this screen shows, in two or three sentences; the keys that work here; what the marks mean; ways to PLUGINS, SETTINGS and About.
- The marks come from the same table that the rain draws from. This takes over the MARKS panel of job 5.8.
- It is a dialog with a name, and keeps Tab inside it. The rain behind it goes on.

**Tests**
- It opens and closes on each screen and on a wall, by key and by button, and the focus comes back.
- Every mark the rain can draw is in it, and every key in it is in `core/keys.ts`.
- At the largest text size in the smallest window, everything in it can be reached.

**Done when:** tests pass.

## Job 24.3: Steer the rain

**Needs:** 24.1. **Files:** `src/rain/RainWall.tsx`, `src/screens/Rain/`, `src/wall/`, and tests

**Build**
- On RAIN and on a wall, the arrows work without pressing Tab first. Left and right go to the next session, up and down to the next of its columns, in the order they have on screen. The chosen session is decoded, as when it is pointed at.
- Enter does what a click does in that layout. Escape goes back, as now.
- `r` goes to the next session that waits for the person, and says so when there is none. `m` switches between Downpour and Monitors.
- The choice stays on its session when sessions are read again or the layout changes. If that session goes, the nearest one is chosen.
- The choice is clear in every palette, and not by colour alone. What was chosen is read out by a screen reader.

**Tests**
- From the moment the screen opens, arrows and Enter alone open the third session.
- A reading that adds and removes sessions doesn't move the choice to another one.
- With nothing waiting, `r` changes nothing but the message.

**Done when:** tests pass.

## Job 24.5: The rain's controls in the help

**Needs:** 24.2, 24.3. **Files:** `src/shell/Help.tsx`, `src/screens/Rain/`, and tests

adam asked for this on 2027-01-01: the bar above the rain shows only with the help, and has arrow keys of its own.

**Build**
- RAIN has no header, and the rain takes its place. At the top of the help on RAIN are DOWNPOUR, MONITORS, ALL SCREENS when there is more than one, and REFRESH. ALL SCREENS is a switch that says whether it is on.
- Down goes from the top of the help into the controls and on to the rest, and up goes back. Left and right go from one control to the next, and Enter or Space uses it. Left and right still steer the rain while the focus is on the help itself.
- Sessions running, tokens today and +N MORE are in the panel below the rain while no session is being read. If some agents don't report tokens, it still says which ones are covered.

**Tests**
- With the help closed, none of the controls is on the screen. With it open, each can be reached and used with the arrows and Enter alone.
- With the help open, a switch of layout shows at once in the rain behind it.
- Everything the header said can still be read without opening the help.

**Done when:** tests pass.

## Job 24.6: The arrows on every screen

**Needs:** 24.3. **Files:** `core/arrows.ts` and test, `src/shell/useArrows.ts`, `src/rain/RainWall.tsx`, `core/keys.ts`, `e2e/arrows.spec.ts`

adam, 2027-01-02: "arrow keys feel right in the rain, but they should allow me to traverse each screen, with esc to release arrow keys control or mouse click", and that this means every screen of Operator and the monitors in the Monitors layout **[adam]**. The rest is **[call]**.

**Build**
- On every screen but the rain, an arrow goes to the nearest control that way, from anywhere in the window. Enter opens, presses or switches it. Where there is only text to read, the screen scrolls.
- Left at the edge goes to the sidebar, and right comes back.
- Escape first does what it did, such as closing an open session. With nothing left to close it lets go of the arrows, and so does a mouse click. Then they scroll. Tab, or opening a screen, takes them up again.
- While a screen still loads as rain, the first arrow ends the rain and goes on the screen, once there is something on it.
- A field keeps its arrow keys. Only when an arrow led there do up and down leave a field of one line, a slider or a list, so that nobody gets stuck.
- In Monitors, up and down go to the tile above or below, and from the last row to the buttons for the session's parts. Downpour stays as it is.

**Tests**
- Every screen, an open session and a plugin's page: each control can be reached by arrows alone, in a wide and a narrow window (checked with a script).
- Escape, a click, Tab, fields, the sidebar and Monitors, in window tests.

**Done when:** tests pass.

## Task 24.4: Try it (person)

Use the rain for a while without the mouse. Are the arrows right in both layouts? Does VoiceOver still work with single keys on?

adam on 2027-01-02: the arrows "feel right in the rain". They asked for arrows that go through every screen too, until Escape or a click. VoiceOver is tried in 25.5.
