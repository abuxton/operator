# Accessibility

What Operator was checked against, what it meets, what it doesn't, and how each was tested. Last checked on 1 January 2027, on version 0.1.1. This is our own review, not a certificate.

## In short

- **Accessible mode** is in SETTINGS, at the top. With it on, the review found nothing that fails WCAG 2.2 level A or AA. What only a person can confirm is listed [below](#not-tested).
- **The usual look** falls short in five places, listed under [What the usual look doesn't meet](#what-the-usual-look-doesnt-meet). Each is met in accessible mode.
- The mode comes on by itself while the computer asks for more contrast. On a Mac that is System Settings, Accessibility, Display, Increase contrast. Switched on or off by hand, it stays that way.
- With Reduce motion set on the computer, nothing in Operator moves, in either mode.

Something in your way? [Open an issue](https://github.com/abuxton/operator/issues/new) and say what you use, such as VoiceOver or a switch.

## The standards

| Document | How it is used here |
|---|---|
| [WCAG 2.2](https://www.w3.org/TR/WCAG22/), levels A and AA | The list that Operator is checked against. The window is a web page inside. |
| [WCAG2ICT](https://www.w3.org/TR/wcag2ict-22/) | The W3C's guidance on reading WCAG for software that isn't a website. It sets no requirements of its own. |
| EN 301 549, chapter 11 | The European standard for software. [Version 4.1.1](https://nda.ie/news/en301549-published), from September 2026, uses WCAG 2.2 level AA. Only its rule that an app follows the computer's own settings was looked at besides. The rest of it was not reviewed. |

Some points of WCAG are about a set of pages and don't apply to one app: 2.4.1, 2.4.5, 3.2.3, 3.2.4 and 3.2.6.

## What accessible mode does

When RAIN opens, or is refreshed, the rain falls once, for about three seconds. The sessions then glide to Monitors and everything stands still. On each of the other screens the rain is still from the start. With Falling rain switched off under SETTINGS, Effects, it doesn't fall at all. The mode also skips the start-up, is silent, and takes away the glow, the scanlines and, after that one fall, the rain in the background. Text is aimed at 7:1 against what is behind it, and is never under 4.5:1. Borders are at least 3:1, and agents' own colours are moved to a shade that can be read. The marks above a session are at full strength, and the agent's comes first. A day in the calendar is at least 24 by 24 pixels. The day chart opens with its table, the hour chart has its figures under it, links show their address, and the mark around what has the focus is thicker.

None of your settings change. They are back when it is off.

## What the usual look doesn't meet

| Point | What falls short |
|---|---|
| 1.4.3 Contrast | Text needs 4.5:1. Scanlines darken a third of the lines, which takes the dimmest text on a highlighted row from 4.6 to about 4.1:1. The letter or icon of an agent keeps the agent's own colour, which is only sure to reach 3:1. The agent's name is beside it or in the button's name. |
| 1.4.11 Non-text contrast | The marks above a quiet session fade with it, in blue to about 1.7:1. Shapes need 3:1. Pointing at the session or going to it with the keyboard says the same in words. |
| 1.4.13 Content on hover or focus | The address of a link, and the labels in the strip along the top, go away when the pointer moves on to them. |
| 2.1.1 Keyboard | How many sessions began in an hour shows only when the bar is pointed at. Screen readers are told. |
| 2.5.8 Target size | A day in the calendar is about 19 by 21 pixels. The least is 24 by 24. |

## The hard parts

**Motion (2.2.2).** What moves by itself beside other content may do so for 5 seconds without a way to stop it. In accessible mode the one fall, the glide and the frames that appear after it take 4.8 seconds together. They are timed by the clock, so a slow computer doesn't make them longer. In the usual look the rain doesn't end. It can be stopped with Falling rain under SETTINGS, Effects, with accessible mode, or with the computer's Reduce motion. With Reduce motion there is no fall either, in accessible mode or out of it.

**Flashes (2.3.1).** Four seconds of Downpour were measured with the default settings, and again with speed, density, glow and background at their highest. In any second, the part of the window that flashed more than three times was at most 768 square pixels, in scattered places. The limit is 21,824 in one place. This was measured on Linux without a graphics chip. In full-page rain each place lights up once as a drop passes. Worked out from its speed and the length of its drops, and not measured, that is at most 2.7 times a second, in the smallest window at the highest speed.

**Meaning carried by colour (1.4.1).** Every state has a word or a shape too. In the day chart, colour alone tells agents apart, and the table under it has the same figures.

**The white rabbit.** A waiting session has "waiting for you" in its name. When one begins to wait, screen readers are told once, on any screen. The key `r` goes to it.

**The rabbit's visits.** At most every 20 minutes a button shows for 10 seconds on RAIN, beside a session that is done or nearly out of context. It says why in words and screen readers are told once. It stays while it has the focus or is pointed at. It only leads to a session that is on the screen anyway, and Surprises under SETTINGS, Effects, switches it off. In accessible mode, and with Reduce motion, it doesn't hop.

**Your own colours.** Text stays at 4.5:1 or more for any accent and background, apart from agents' letters and scanlines in the usual look. An agent's name takes the nearest shade of its colour that can be read. 206 pairs are tested with every build.

**Text size (1.4.4, 1.4.10).** UI scale goes to 200%. At that size a window 640 points wide needs no scrolling sideways on any screen, in either mode, apart from the calendar, which has its own scroll bar.

**Keys (2.1.4).** Single keys can be switched off under SETTINGS, Keyboard. See [the keys](keyboard.md).

**Finding skills.** The fixed words in the search line are the field's name. A screen reader is told that a search runs, and then how many were found. With less motion, or in accessible mode, no rain falls over the results.

**Installing skills.** Each step takes the focus to its heading and works with the keyboard. What is installed already or has a taken name says so in words. How many skills are chosen is told as it changes.

**Installing an agent's plugins.** The same steps, with the same focus. What can run by itself is a list of buttons with its command in words, and each goes to its line.

**A skill's files.** They show as plain source. Long lines wrap, and a character that wouldn't show is spelt out as its code point, which a screen reader reads too. Each line that is worth reading has a button that takes the focus there.

## Point by point

"Yes" is met, "No" is not, "n/a" has nothing it applies to.

| WCAG 2.2, A and AA | Usual look | Accessible mode | How it was checked |
|---|---|---|---|
| 1.1.1 Non-text content | Yes | Yes | Scan, and read in the code: drawings are hidden or have a name, and each stream has a named button |
| 1.2.1 to 1.2.5 Audio and video | n/a | n/a | There is none |
| 1.3.1 Structure, 1.3.2 Order, 1.3.3 Senses | Yes | Yes | Scan, and read in the code |
| 1.3.4 Orientation, 1.3.5 Input purpose | n/a | n/a | A desktop window, which asks nothing about the person |
| 1.4.1 Use of colour | Yes | Yes | Looked at |
| 1.4.2 Audio control | Yes | Yes | No sound lasts 3 seconds, and SOUND in the sidebar stops them all. Accessible mode is silent |
| 1.4.3 Contrast | No | Yes | Scan, and calculated for 206 pairs of colours |
| 1.4.4 Resize text | Yes | Yes | At 200% |
| 1.4.5 Images of text | Yes | Yes | Looked at. The block letters are decoration with a real heading |
| 1.4.10 Reflow | Yes | Yes | Measured at 320 pixels wide |
| 1.4.11 Non-text contrast | No | Yes | Calculated |
| 1.4.12 Text spacing | Yes | Yes | The four spacings of WCAG applied to every screen |
| 1.4.13 Hover or focus | No | Yes | By pointer and keyboard. Escape hides labels in both |
| 2.1.1 Keyboard | No | Yes | Every screen by keyboard |
| 2.1.2 No trap, 2.1.4 Single keys | Yes | Yes | By keyboard |
| 2.2.1 Timing | Yes | Yes | Only the rabbit's visit ends by itself, and it can be switched off. See above |
| 2.2.2 Pause, stop, hide | Yes | Yes | See above |
| 2.3.1 Flashes | Yes | Yes | Measured, see above |
| 2.4.2 Title, 2.4.3 Focus order, 2.4.4 Link purpose, 2.4.6 Headings and labels | Yes | Yes | Scan and by keyboard |
| 2.4.7 Focus visible, 2.4.11 Focus not obscured | Yes | Yes | By keyboard. Escape closes the help if it covers something |
| 2.5.1 Gestures, 2.5.2 Cancellation, 2.5.7 Dragging | Yes | Yes | Read in the code. Sliders also take a click |
| 2.5.3 Label in name | Yes | Yes | Scan. It also names the session buttons, because the agent's letter is not part of the name. We count the letter as a symbol |
| 2.5.4 Motion actuation | n/a | n/a | Nothing uses it |
| 2.5.8 Target size | No | Yes | Scan. Streams can be narrower, and the panel below has a larger button for each part |
| 3.1.1 Language, 3.1.2 Language of parts | Yes | Yes | English. The falling characters are decoration |
| 3.2.1 On focus, 3.2.2 On input | Yes | Yes | By keyboard |
| 3.3.1 to 3.3.4 Errors and labels | Yes | Yes | Scan, and read in the code |
| 3.3.7 Redundant entry, 3.3.8 Authentication | n/a | n/a | There are no forms in steps and no sign-in |
| 4.1.2 Name, role, value | Yes | Yes | Scan |
| 4.1.3 Status messages | Yes | Yes | Window tests |

## How it was tested

- **Scan:** [axe-core](https://github.com/dequelabs/axe-core) on every screen, both layouts, an open session, an agent's page, the help, a dialog and a wall, in both modes, with invented sessions. In accessible mode also with a light background and with Ember. A scan finds only part of what can be wrong.
- **By keyboard, and measured:** by Claude, driving the built app on Linux.
- **With every build:** [`e2e/accessibility.spec.ts`](../e2e/accessibility.spec.ts) and [`core/palette.test.ts`](../core/palette.test.ts) check the mode, the announcements, the focus, 200% and the contrast of colours, and scan every screen, both layouts, an open session, an agent's page and the help in both modes.

## Not tested

- **VoiceOver**, or any other screen reader, by a person. That names and announcements are there is tested. Whether they make sense to listen to isn't.
- **Increase contrast on a real Mac.** The signal the system gives was imitated.
- Voice Control, Switch Control and the Zoom of macOS.
- The Mac's own menus and folder dialogs, which are the system's, and Operator's icon in the menu bar with its menu. The icon stands still. It changes, and its tooltip says so, when a session waits.
- The text of documents that plugins from others bring.
