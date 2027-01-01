# 17: Easter eggs

**Needs:** 05. **Spec:** section 5.8.

## Outcome

Three surprises for people who know the film: a phrase that rains equipment, a pair of fuses that change how much you see, and a white rabbit worth following.

## Approach

Each one is a nod, not a copy. The repo is public and the film is copyrighted, so the drawings, movement and words are ours, and no egg restages a scene. Two of them also do something useful, so they stay fun after the first time. They use the rain engine and the ASCII kit as they are.

## Out of scope

Shots, characters, dialogue, music or sound from the film. Saying the phrase aloud, which waits for voice control. Sounds, which can follow 16. A list of the eggs in the app.

## Job 17.1: The phrase and the kit drop

**Files:** `core/eggs.ts` and test, `src/eggs/{useTypedPhrase.ts,KitDrop.tsx}` and tests, `src/ascii/art/kit-*.txt`

**Build**
- `matchesKitPhrase(text: string): boolean`. Lower-case it, treat punctuation as spaces, and split into words. It matches when the words include `need` and at least two `guns`, so typos elsewhere don't matter.
- `useTypedPhrase` keeps the last 80 characters typed anywhere in the window, in memory only, and forgets them after 5 seconds without a key. It listens in the session search box too, but not in any other text field.
- Outside a text field, single letters are keys once ticket 24 is in, and the phrase has several of them. Decide how the two live together before building this. The simplest is that the phrase counts only in the search box.
- The kit drop, about 6 seconds: the streams on screen let go of their characters, which land as ASCII equipment and pile up from the bottom edge until the window is full. Then the pile breaks up into rain and the screen returns as it was.
- The equipment is our own joke about what agents carry: foam-dart blasters, water pistols, spanners, cable reels, rubber ducks, floppy disks. At least 8 pieces, each at most 24×8.
- Escape, a click or any key ends it at once. With reduced motion, one still picture of the full pile shows for 3 seconds.
- Agents carry on being read throughout. If a screen fails or the window is hidden, the drop ends.

**Tests**
- `matchesKitPhrase` is true for `operator i need, guns lost of guns` and `Operator, I need guns. Lots of guns!`, and false for `guns`, `i need guns`, `gunshot guns need` and an empty string.
- Typing the phrase with a 6-second pause in the middle does nothing.
- Typing it in a session's note does nothing.
- After the drop, the same screen, scroll position and focus are back.

**Done when:** tests pass, and nothing on the drop looks taken from the film.

## Job 17.2: Two fuses

**Files:** `src/eggs/Fuses.tsx` and test, `core/sample-sessions.ts`, `src/screens/Rain/`

**Build**
- Two small glass fuses with the rain's controls, at the top of the help (job 24.5), our own design, one amber and one violet. adam asked for a red and a blue pill. Those are a prop from the film, so this keeps the choice between two views and gives it its own look. They are a pair of toggle buttons named FULL DETAIL and CALM. Neither is on at first.
- Amber, FULL DETAIL: every stream shows its label and every group its panel text, all at once.
- Violet, CALM: a slow, dim rain of about 12 made-up sessions replaces the real ones on RAIN. They come from a small fixed set in `core/sample-sessions.ts`, because the `demo` plugin is left out of release builds. Agents still run and are still read, and other screens stay real.
- The panel below the rain says CALM · SAMPLE DATA for as long as it is on, also while a session is being read and with the help closed, and its token count is hidden, so nobody takes it for the real thing. Opening a sample stream explains what it is and offers a way back.
- A real error, or a plugin that goes stale, still shows in CALM.
- Pressing the one that is on goes back to normal. The choice lasts until the app closes.
- Neither uses the error or warning colour, and each fuse has its name as text, so colour is never the only sign.

**Tests**
- Only one is on at a time, and both can be off.
- In CALM no real session title is on RAIN, no sample session appears in SESSIONS, TOKENS or ACTIVITY, and a failing plugin still shows its message.
- After a restart, CALM is off.
- Both work by keyboard and have `aria-pressed`.
- With 60 sessions, FULL DETAIL has no overlapping labels: those that don't fit are left out.

**Done when:** tests pass, and both stay under the frame budget with 20 sessions.

## Job 17.3: White rabbit

**Needs:** 5.8. **Files:** `core/rabbit.ts` and test, `src/eggs/Rabbit.tsx` and test

Job 5.8 builds the rabbit itself: one white character, for a session that is waiting for the person. This job is what is left, a rarer visit to a session that nobody is waiting on.

**Build**
- `pickRabbitSession(sessions: Session[], seen: Map<string, number>, now: number): string | null`: a session worth a look. First, one that ended in the last hour and hasn't been opened since. Then a running one using 90% or more of its context. Otherwise `null`, and no rabbit.
- The same character as in 5.8, so there is one rabbit in the app. It hops across the rain to that session's group, sits for 10 seconds, then hops away.
- A session that is waiting for the person has its own rabbit, so it is never picked here.
- At most once every 20 minutes, never during start-up, and never for the same session twice.
- It is a real button named "Follow the rabbit to" and the session's title. Following it opens the session.
- With reduced motion it appears beside the group without hopping.
- In a light theme it takes the text colour, so it can still be seen.
- One setting, "Surprises", on by default, turns off this visit and the phrase. It leaves the rabbit of 5.8 alone, because that one says something the person needs to know.

**Tests**
- With nothing worth a look, `pickRabbitSession` gives `null`.
- An unopened session that just ended wins over one at 95% context.
- A session it already visited isn't picked again.
- With several screens in use, one rabbit appears, on the screen that has the session.
- Surprises off: no visit, and the phrase does nothing. A waiting session still has its rabbit.

**Done when:** tests pass.

## Task 17.4: Find them (person)

Type the phrase, try both fuses, and leave the app open until the rabbit comes. Is each one still fun the third time? Is once every 20 minutes too often?
