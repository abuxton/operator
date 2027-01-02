# 05: Live workload rain

**Needs:** 04. **Spec:** section 5.2 (the RAIN screen), 5.7.

## Outcome

The home screen is a full window of falling code in which each agent session is a group of streams: the conversation, its tools, its files, its subagents and its skills. At a glance the person sees who is busy and with what. The app boots into a downpour that never stops, turns into a wall of monitors on a click or after a while, and fits any window and any number of screens.

## Approach

The rain engine from 03 already has a `live` mode. This ticket adds pure functions in front of it: one turns sessions into groups of streams, two lay those groups out, and one shares them between screens. All are tested without a browser. Because a layout is only a set of positions, moving from Downpour to Monitors, resizing, and gaining a screen are the same thing: slide each group from where it was to where it should be. Over the canvas goes a layer of real buttons for pointer, keyboard and screen reader.

The [prototype](https://claude.ai/artifact/XRkWXk6Z9fK7Gj3NJTEoFA) shows the look to match. Its code is a throwaway: take proportions from it, not structure.

## Out of scope

Shorthand in the characters (13). Sound (16). Notifications. A menu-bar or screensaver version. The prototype's Depth layout. Choosing which sessions go on which screen. The SKILLS screen: until 14, a skill opens its session.

## Job 5.1: Sessions to groups of streams

**Files:** `core/workload.ts` and test

**Build**
- `toGroups(sessions: Session[], now: number, opts: { windowHours: number }): StreamGroup[]`
- `interface StreamGroup { key: string; agent: string; stale: boolean; streams: WorkloadStream[] }`
- `interface WorkloadStream { id: string; kind: 'main' | 'about' | ThreadRecord['kind']; label: string; speed: number; length: number; brightness: number; link: { to: 'session'; key: string; anchor?: string } | { to: 'skill'; name: string; agent: string } }`
- Included: running at any age, or active in the last `windowHours` (default 24, a setting).
- Which streams a group has, their order, the least of 3 and the most of 8: spec section 5.2.
- Main `speed`: running 1, idle 0.25, unknown 0.1, ended 0.05. Other streams: 1 when they fall by the rules in the spec, else 0.1. About streams fall like the main one. All are 0.05 when stale.
- Main `length`: context use from 0.15 to 1; with no figure, 0.3. Others: `min(1, 0.15 + log10(count + 1) / 3)`.
- `brightness`: 1 when active in the last minute, falling evenly to 0.25 at the edge of the window. Main is never dimmer than its group's other streams.
- `workloadSummary(sessions, now): { running: number; tokensToday: number | null; covers: string[] }`. `tokensToday` is `null` if no session has `daily`. `covers` lists the agents that do.

**Tests**
- A running session with tools, files, 2 subagents and 1 skill gives 6 streams in the spec's order. Once ended, it gives a main stream and 2 About streams.
- 9 subagents and 3 skills give 8 streams, with the most recent 5 of the 12.
- A subagent that finished 9 minutes ago is there. At 11 minutes it isn't.
- No `threads`: a main stream and 2 About streams.
- A session exactly 24 hours old is included. An `updatedAt` in the future gives brightness 1.
- "Today" is the local day.

**Done when:** tests pass.

## Job 5.2: Layouts

**Needs:** 5.1. **Files:** `core/rain-layout.ts` and test

**Build**
- `interface Area { width: number; height: number }`
- `interface Placed { key: string; x: number; y: number; width: number; height: number; cell: number; frame: boolean; form: 'streams' | 'title'; streamIds: string[] }`
- `interface Layout { groups: Placed[]; hiddenSessions: number }`
- `layoutDownpour(groups: StreamGroup[], area: Area, density: number): Layout` and `layoutMonitors(groups: StreamGroup[], area: Area, density: number): Layout`.
- `blend(from: Layout, to: Layout, t: number): Layout` for every move. A group in only one of them fades in or out where it stands.
- Rules, widths and minimum sizes: spec section 5.2. Character cells are 10 to 26 px wide. In Downpour, streams are dropped in the spec's order before any session is.
- `layoutMonitors` searches arrangements as the spec describes. The prototype's version is in `prototypes/matrix-look/app.js` on branch `claude/project-thread-kgiv1c`.
- Order is by when a session first appeared, not by activity, so groups don't jump about. In Monitors, a session changes row only when it starts or stops running.

**Tests**
- For both layouts, at 320×480, 390×760, 700×500, 1200×750, 2560×1440 and 5120×1440, with 1, 9 and 60 groups: nothing overlaps, nothing is outside the area, and every session is placed or counted in `hiddenSessions`.
- 9 sessions, 4 running, at 1200×750 in Monitors: all have streams, and the running ones are larger.
- With too little room, ended sessions become `title` before idle ones, and running ones never do.
- 9 sessions at 400 px wide in Downpour stack into two or more bands.
- A session that only gets busier doesn't move.
- `blend(a, b, 0)` equals `a` and `blend(a, b, 1)` equals `b`.
- 0×0, and 0 groups, give an empty layout.

**Done when:** tests pass, and 60 groups lay out in under 2 ms.

## Job 5.3: RAIN screen

**Needs:** 5.2. **Files:** `src/screens/Rain/*.tsx`, `src/rain/engine.ts`, `e2e/workload.spec.ts`

**Build**
- Full content area. (Job 24.5 later moved the header's controls into the help, and its figures below the rain.) Header: `4 RUNNING · 1.2M TOKENS TODAY`, naming the agents covered when not every agent on screen reports tokens. Agent names come from manifests. A switch between DOWNPOUR and MONITORS.
- This replaces the stand-in RAIN screen from 03. It keeps calling `useStreamTargets(targets, { ready, strip: false })`.
- The engine's `live` mode takes its positions from a `Layout` instead of repeating targets.
- The head of a main stream is the agent's sigil. Other heads are the kind marks in the spec's sketch, added to the bundled font or drawn by us if it lacks them.
- Hover, focus, click, touch and the decode panel, including where it goes in a short window: spec section 5.2. The rest of the screen dims while a group is decoded.
- Keyboard: one Tab stop. Left and right move between sessions, up and down between a session's streams.
- A stream that starts, stops or appears does so smoothly over about a second. A resize slides groups over 250 ms, starting from wherever they are.
- `+12 MORE` links to SESSIONS.
- RAIN is the screen the app opens on.
- No sessions: our own drawing for RAIN, and the plugins' reasons.
- A setting, RAIN CHARACTERS, in Settings under Colours: KATAKANA, the default and unchanged from 03, or SWITCHBOARD, our own drawn marks with digits and code punctuation. It is saved, applies at once to every kind of rain and to every window, and an unknown saved value falls back to katakana.
- The demo plugin's projects get plain invented names.

**Tests**
- Playwright with `demo`: the busiest demo session shows as many stream buttons as `toGroups` gives it. Its files stream opens its detail at the files section.
- The keyboard alone can reach a subagent stream and open it.
- Resizing from 1400 to 480 px and back keeps the decoded session decoded, and every button lies over its group.
- A touch tap decodes, and a second one opens.
- With reduced motion, nothing moves and every stream can still be opened.
- Hiding the window stops the frame loop.
- A new install shows katakana. Choosing SWITCHBOARD changes the rain without a reload, and it is still chosen after a restart.

**Done when:** it stays under the frame budget with 20 sessions of 6 streams for 10 minutes, and memory doesn't keep growing.

## Job 5.4: Rain that never stops, or settles after a while

**Needs:** 5.3. **Files:** `core/rain-settle.ts` and test, `src/rain/useRainLayout.ts`, `src/screens/Rain/`, `core/settings.ts`

Changed on 2026-12-31, after adam tried the app: the rain is continuous, and settling is a setting.

**Build**
- `createSettleTimer(seconds: number)` with `tick(dtMs, waiting): boolean`. Only drawn frames count, so a hidden window waits. `waiting` starts the count over.
- `useRainLayout(chosen, choose, waiting): RainLayout`. The chosen layout, or else Downpour, or Monitors when nothing may move.
- Clicks, Escape and what decoding does in each layout: spec section 5.2.
- Settings: `rainSettles` (default off) and `rainSettleAfter` in seconds (default 6), shown as THE RAIN FALLS: FOREVER / FOR A WHILE, then 6 seconds, 30 seconds, 1 minute or 5 minutes.
- Each screen keeps its own layout until Operator closes. It isn't saved.

**Tests**
- With the setting off, Downpour is still falling long after 6 s.
- With it on, Monitors comes at 6 s. Reading a session starts the count over.
- Time while the window is hidden doesn't count.
- Clicking in Downpour opens Monitors with that session lit. Clicking there opens the session. Escape goes back to the rain.
- Reduced motion starts in Monitors and never settles.

**Done when:** the streams visibly keep falling through the move, with no blank or jumped frame.

## Job 5.5: Use every screen

**Needs:** 5.4. **Files:** `core/rain-walls.ts` and test, `electron/walls.ts` and test, `src/wall/`, `core/api.ts`, `e2e/walls.spec.ts`

**Build**
- `shareSessions(groups: StreamGroup[], screens: { id: string; area: Area }[], previous: Map<string, string>): Map<string, string>`, session key to screen id, by the rules in spec section 5.2. The main window is one of the screens, with id `main` and the area of its rain, and is always there.
- The main window's rain, and each wall, draws only its own share. The header adds `4 ON THIS SCREEN` while a wall is open.
- `createWallManager(deps: { displays(): Display[]; openWindow; onDisplaysChanged; … })`: one frameless window per other display, covering its work area. Don't use macOS full-screen mode, which would move each wall to its own space.
- Walls use the same preload and the same security rules as the main window. They render only the RAIN canvas and its buttons.
- `walls.setEnabled(on)`, `walls.close(id)`, `walls.openSession(key, anchor?)`, which shows and focuses the main window.
- The choice is saved, with the screens it applied to. A known screen is matched by its id, then by size and position, because ids can change.
- `display-added`, `display-removed` and `display-metrics-changed` are gathered for 500 ms before acting: docking a laptop sends several.
- If the main window moves to a screen with a wall, that wall moves to the screen it left.
- Closing the main window closes the walls.
- USE ALL SCREENS is hidden when there is one screen.

**Tests** (fake displays)
- 12 sessions, 4 running, two equal screens: 2 running on each, and 6 sessions on each.
- A screen with twice the area gets about twice the sessions.
- Every session is on exactly one screen, for 1 to 4 screens and 0 to 60 sessions.
- Moving the main window from RAIN to SESSIONS and back changes no session's screen.
- Removing a wall moves only its sessions. Adding one back moves as few as possible.
- With no walls open, the main window gets every session.
- Removing and adding a display within 500 ms opens and closes nothing.
- A saved wall whose screen isn't there at launch opens nothing, and opens when it is plugged in.
- Playwright: with a wall forced open on the only screen by a test flag, no session has streams in both windows, and clicking a stream on the wall opens that session in the main window.

**Done when:** tests pass, and Task 5.6 has been done on real screens. CI has only one, so this can't be proved there.

## Job 5.7: Fill the space around sessions

Built on 2027-01-01 in PR 63, as adam asked after seeing wide gaps on a large screen. Spec section 5.2 says what it does.

In a cloud container without a graphics card, Downpour with 20 sessions took about 70 ms a frame, before and after this job. On adam's Mac, `develop` takes about 2 ms in the rain lab, against a limit of 4 ms (measured on 2027-01-01), so it needs no fix.

## Job 5.8: Five marks, icons and the white rabbit

**Needs:** 5.7, 23.1. **Files:** `core/contract/`, `core/workload.ts`, `core/config.ts`, `src/rain/`, `src/screens/{Rain,Settings}/`, `plugins/*/`, and their tests

adam chose this on 2027-01-01, with the rabbit only for a blocked session. It began as four marks. The fifth, for context, was adam's choice the same day, knowing that wider sessions mean fewer on a small screen. Spec section 5.2 has the columns and the rules.

**Build**
- First, check on a real Mac what Claude and Copilot note while they wait for a permission, wait for an answer, work, and have finished a turn. Print field names, states and counts only, never prompts, titles or folders.
- The manifest gains an optional icon beside an agent's `sigil`. Session records gain optional fields for where it runs, whether it waits for the person, and what it is doing. All are optional, so the contract stays at version 1.
- Each bundled plugin fills in what it knows. Ollama knows where it runs and that a chat is open, and no more.
- `toGroups` gives every session five streams. Counts of tools, files, subagents and skills stay in the decode panel, and each still opens its part of the session.
- The setting for letters or icons, with its control in Settings.
- MARKS, a button above the rain, explains every mark. Ticket 24 moves this into the help panel.
- The letter at the top has the session's own colour, and each column a slightly different tone, so it can be read without standing out **[adam]**. Only the rabbit is white.
- Each mark has words for a screen reader, and none relies on colour alone.

**Tests**
- A session with any number of tools and subagents has five streams, and so has one that reports nothing.
- The cup changes at 50% and at 80% of the context. Opening the fifth column leads to the session's context. The panel under the rain says the figure in words. A session without one shows as not known.
- A field that a plugin leaves out shows as not known, never as a guess.
- The rabbit appears for a session that waits for a permission or an answer. It doesn't for one that has finished its turn, and it goes when the person has answered.
- With reduced motion nothing hops, and the state mark still shows it.
- Everything that could be opened from a stream before can still be opened, by keyboard too.

- A session that waits for another reason, such as an open menu in Claude Code, shows as not known and gets no rabbit.

**Done when:** tests pass, on a real Mac a Claude session that shows a permission prompt gets its rabbit, and the frame time there is still under 4 ms with 20 sessions.

## Job 5.9: The columns in a random order

**Needs:** 5.8, and 24.3 if that is in first. **Files:** `core/workload.ts` and test, `core/config.ts`, `src/rain/`, `src/screens/{Rain,Settings}/`, the help panel, and tests

adam asked for this on 2027-01-01: a random order makes the marks more subtle. It is the default, and a setting brings back the fixed order, led by the agent.

**Build**
- The order is worked out from the session's key. So each session has its own, and it is the same after a reading, in the other layout, on another screen and after a restart.
- A setting with two choices, random and fixed, with its control in Settings. A change shows at once.
- The tones that tell columns apart stay with what a column says, not with its place.
- In a narrow window the same columns give way as in the fixed order.
- The arrows follow the order on screen. The panel under the rain and the help panel keep the fixed order, because that is where people learn the marks. Help says that the order in the rain is random when it is.

**Tests**
- The same session has the same order every time, and 100 sessions use many different orders.
- Every session still has all five columns, once each.
- With the fixed order, everything is as in 5.8.
- A rabbit still hops through all five, and its still mark is where that session's state is.

**Done when:** tests pass.

## Job 5.10: Full-page rain (built, PR 173)

**Needs:** 5.4, 5.8 and 17.3. **Files:** `src/rain/{FullRain,RainView}.tsx`, `src/rain/full.ts` and test, `src/rain/useRainLayout.ts`, `src/screens/Rain/`, `core/keys.ts`, `e2e/full-rain.spec.ts`

adam, 2027-01-02: "the rain page should keep raining until focused then change to the rain or monitor layout as it does now. and you should be able to use escape button to come back up that dig down so monitor to rain to full page rain."

**As built**
- RAIN opens as full-page rain: each agent's colour and characters, no titles and no panel below. A click, Enter or an arrow key shows Downpour, and from there everything is as before. Pointing alone only shows the words SHOW THE SESSIONS for a few seconds **[call]**.
- Escape goes up one level at a time: Monitors, Downpour, full page. On a wall, once more closes it.
- A session that waits for the person has its white rabbit here too, as small as in Downpour **[adam]**, hopping down through the session's own columns. It was a large one at first, and adam prefers the small one. The words say how many wait, and `r` goes there. A visit of 17.3 sits in the lower half and can be pressed.
- FULL RAIN joins the controls in the help. The View menu has only Downpour and Monitors.
- "For a while" settles into Monitors from the full page too.
- With reduced motion, in accessible mode and with falling rain off there is no full page, and everything stays as it was.
- Cost: a column is drawn again only when its drop reaches another row. The median frame is 1.0 ms, against 1.6 ms for Downpour, on Linux without a graphics chip. It isn't measured on a Mac.

## Task 5.6: Leave it running (person)

Use it for a working day with your other screens connected. Unplug and reconnect one. Is it clear at a glance who is busy? Do the streams of one session read as one thing? Is the rain right falling forever, or do you want it to settle? Does splitting sessions across screens work when you're looking for one?
