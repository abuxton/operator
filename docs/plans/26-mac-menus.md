# 26: Mac menus and a menu bar icon

**Needs:** 24. **Spec:** sections 5.2, 5.11, 5.12. **Issue:** #96. In 0.1.1, apart from the try-out by a person.

## Outcome

The Mac's menus hold Operator's settings, screens, rain controls and help. An icon at the right of the menu bar shows when a session waits for you, and opens a small menu.

## Approach

adam asked for both on 2027-01-01 **[adam]**: the help and the settings in the Mac's menus, because this is a desktop app, and an icon at the top of the screen. The rest is **[call]**.

Menus show what the app can already do, in the place where Mac users and VoiceOver look for it. They add no function of their own. The keys in them come from `core/keys.ts`, so menus, help and `docs/keyboard.md` can't differ.

## Out of scope

Notifications. A window that drops down from the icon: Apple [advises a menu](https://developer.apple.com/design/human-interface-guidelines/the-menu-bar) there. Starting Operator when the Mac starts. Menus and icons on Windows and Linux.

## Job 26.1: The menus

**Files:** `electron/menu.ts` and test, `core/{keys,api}.ts`, `src/shell/App.tsx`, `src/help/`, and window tests

**Build**
- Under Operator: About, which opens SETTINGS at About, then Settings… with Cmd and comma.
- Under View: the screens in the order of the sidebar, each with Cmd and its number, then Downpour, Monitors, All screens and Refresh. What is on has a tick. What can't be done now is grey, not gone.
- Under Help: the help panel, the keys, how to read the rain, the page of each plugin, and a link for reporting a problem.
- A menu item does the same as its control in the window, and both show a change at once, whichever was used.
- With no window open, an item opens one first.
- A single letter such as `r` isn't set as a menu's shortcut, because a menu would take it while someone types.
- Refresh takes Cmd+R. Reload moves to Shift+Cmd+R, and it and the developer tools show only while the app isn't packaged.

**Tests**
- Every screen and every rain control is in the menus, and every shortcut shown is in `core/keys.ts`.
- Each item does its work with the window open, closed, and behind another.
- Copy, paste and undo still work in a note.

**Done when:** tests pass.

## Job 26.2: The icon in the menu bar

**Files:** `electron/tray.ts` and test, `electron/tray-icon.ts`, `core/config.ts`, `src/screens/Settings/`

**Build**
- Our own drawing, kept as a map of pixels in `electron/tray-icon.ts`, as a [template image](https://www.electronjs.org/docs/latest/api/tray) in both sizes, so macOS colours it for a light, dark or see-through bar.
- It is quiet rain normally, and the rabbit's upside-down R when a session waits for the person, with a number when more than one waits **[adam]**. It tells by shape, not by colour alone, and never moves.
- Its menu says how many sessions run and how many wait, then has the ones that wait, Open Operator, Settings… and Quit.
- No session names by default, because others may see the screen. A setting shows them.
- A setting switches the icon on and off. Apple asks that people decide about this.
- It is on by default **[call]**, and adam was told. Closing the window leaves Operator running on a Mac, as it does today, but reading sessions stops then. With the icon on, they are read every 30 seconds, so the R still appears. SETTINGS says that Operator keeps running.
- Items are the system's own, with words. What can be on or off is a checkbox or a radio item, so that VoiceOver reads its state.
- The icon has words for VoiceOver, which say the same as its shape.

**Tests**
- One session starts to wait: the icon is the R, without a number. A second: the R with a 2. Both stop: the rain is back.
- With the window closed, a session that starts to wait shows within 30 seconds. With the icon off as well, nothing is read.
- With names off, no part of the menu holds a title, a folder or a prompt.
- Switched off, the icon is gone at once, and Operator goes on.

**Done when:** tests pass.

## Task 26.3: Try both on a Mac (person)

Use the menus for a day. Is the icon easy to see in a light and a dark bar, and next to a notch? Did it ever say that someone waits when nobody did?

- With VoiceOver on, go to the icon. Does it say how many sessions wait, and can you use its menu?
- Close the window and leave it closed for a while. Does a session that then starts to wait show within a minute? macOS may slow an app that has no window.
