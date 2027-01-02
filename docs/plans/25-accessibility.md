# 25: Meet accessibility standards

**Needs:** 24. **Spec:** sections 5.2, 5.4, 5.7, 5.11. **Issue:** #95. In 0.1.1, apart from the try-out by a person.

## Outcome

Operator is checked against named standards, and the result is a page that says what was tested, how, and what wasn't. What falls short is fixed for everyone where the look stays the same. One setting covers the rest.

## Approach

adam asked for it on 2027-01-01 **[adam]**: find suitable web accessibility standards, review the help, the links and the rest against them, and be compliant or have a setting for a compliant mode. The rest is **[call]**.

**Which standards.** The review (25.1) settled this on 2027-01-01:

| Document | What it is | Use here |
|---|---|---|
| [WCAG 2.2](https://www.w3.org/TR/WCAG22/), levels A and AA | The standard for web pages | The list to check against, because the window is a web page inside |
| [WCAG2ICT](https://www.w3.org/WAI/standards-guidelines/wcag/non-web-ict/) | W3C's guidance on reading WCAG for software that isn't a website. It sets no requirements of its own | How to read each point for a desktop app |
| EN 301 549 | The European standard. [Version 4.1.1](https://nda.ie/news/en301549-published) is from September 2026 and uses WCAG 2.2 AA | Only its rule that an app follows the system's own settings was looked at. The rest wasn't reviewed |

**What may be said.** "Compliant" is a claim about all of it, and part of it only a person can confirm. So the app and its documents say what was tested against which standard and on which date, and never more.

**The look stays.** Anything that visibly changes the default look needs adam's yes first. The mode is a choice. It follows the computer's request for more contrast, so it is off for everyone who hasn't asked for that.

## Out of scope

A certificate or a legal statement. Other languages. Windows and Linux assistive tools, until Operator is released there.

## Job 25.1: The review

**Files:** `docs/accessibility.md`

- Every screen, both rain layouts, a wall, the help, the start-up, the dialogs, a plugin's page with its links, and the documents people read.
- For each point of the chosen standard: it passes, it fails, it doesn't apply, or only a person can tell. Each with how it was tested.
- The hard parts get a part of their own: motion that never ends and how to stop it, flashes, dim characters, meaning carried by colour, blurred or small text, text size, focus, the rabbit for someone who can't see it, and a changed palette.
- Also the system's own settings: reduce motion, increase contrast, and VoiceOver's order of reading.
- Ask for what the menus (26) need.

**Done when:** each point has an answer and a method, and adam has read a short summary.

## Job 25.2: Fix for everyone

**Needs:** 25.1. **Files:** those that the review names, and tests

- Everything that fails and can be fixed without a visible change to the default look: names, roles, order, focus, keys, announcements, and the words of links.
- A link's own words say where it goes. One that leaves the app says so.
- Each fix has a test that failed before it, where a test can see it.

**Done when:** tests pass, and `docs/accessibility.md` shows the new state.

## Job 25.3: One accessible mode

**Needs:** 25.1. **Files:** `core/config.ts`, `src/theme/`, `src/rain/`, `src/screens/Settings/`, and tests

- One setting, `accessible`: system, on or off, with its control first in SETTINGS and a place in the Mac menus (26). System is the default, and switches it on while the computer asks for more contrast.
- It covers all that the review found and 25.2 couldn't fix. It wins over single settings such as glow, scan lines and rain while it is on, and changes none of them: switched off, everything is as it was. SETTINGS says which controls it overrules.
- It can be found and switched on by someone who can't use the default look: from the keyboard, and with a name that says what it does.
- When the system asks for less motion, movement stops, but the mode doesn't come on.

**Tests**
- On and off again gives the same settings as before.
- With the mode on, every point that the review gave to it passes.

**Done when:** tests pass.

## Job 25.4: Keep it that way

**Needs:** 25.2, 25.3. **Files:** `e2e/accessibility.spec.ts`, `core/palette.test.ts`, `CLAUDE.md`

- Window tests check what the mode promises.
- The same tests scan every screen, in both modes, with axe-core. It is a development dependency that adam agreed to on 2027-01-01, and doesn't ship. A scan finds only part of what can be wrong.
- The contrast of text and marks holds for every preset and for a sample of colours that people could choose.
- CLAUDE.md says what a new screen has to do.

**Done when:** the tests fail if a name, a focus mark or a contrast is taken away.

## Job 25.6: One fall of rain

**Needs:** 25.3. **Files:** `src/rain/useOneFall.ts`, `core/rain-settle.ts` and test, `src/rain/`, `src/screens/Rain/Rain.tsx`, `src/wall/Wall.tsx`, `e2e/accessibility.spec.ts`

adam tried the mode and asked on 2027-01-02 for one cycle of rain before it freezes, "or the whole affect is lost" **[adam]**. The rest is **[call]**.

- Each time RAIN opens or is refreshed in accessible mode, and when a wall opens, Downpour falls for 3.2 seconds. Then the sessions glide to Monitors, and everything stands still.
- WCAG 2.2.2 lets something move by itself for up to 5 seconds without a way to stop it. The fall, the glide and the frames that appear after it take 4.8 seconds, by the clock and not by frames.
- With the system's Reduce motion on, or Falling rain switched off, nothing falls. The other screens stay still from the start.

**Done when:** tests pass, among them one that keeps the sum under 5 seconds. Built on 2027-01-02, in #139.

## Task 25.5: Try it with VoiceOver (person)

On a Mac, with VoiceOver on and without looking: find a session that waits, open it, read it, change a setting, and open the help. Does the rain get in the way? Is the rabbit announced once, and not again and again? Then switch on Increase contrast in the Mac's settings: does the mode come on, and go off again with it?
