# 17: Easter eggs

**Needs:** 05. **Spec:** section 5.8.

## Outcome

Three surprises for people who know the film: a phrase that rains equipment, a red and a blue capsule that change how much you see, and a white rabbit worth following.

## Approach

Each one is a nod, not a copy. The repo is public and the film is copyrighted, so the drawings, movement and words are ours, and no egg restages a scene. Two of them also do something useful, so they stay fun after the first time. They use the rain engine and the ASCII kit as they are.

## Out of scope

Shots, characters, dialogue, music or sound from the film. Saying the phrase aloud, which waits for voice control. Sounds, which can follow 16. A list of the eggs in the app.

## Job 17.1: The phrase and the kit drop

**Files:** `core/eggs.ts` and test, `src/eggs/{useTypedPhrase.ts,KitDrop.tsx}` and tests, `src/ascii/art/kit-*.txt`

**Build**
- `matchesKitPhrase(text: string): boolean`. Lower-case it, treat punctuation as spaces, and split into words. It matches when the words include `need` and at least two `guns`, so typos elsewhere don't matter.
- `useTypedPhrase` keeps the last 80 characters typed anywhere in the window, in memory only, and forgets them after 5 seconds without a key. It listens in the session search box too, but not in any other text field.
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

## Job 17.2: Red and blue capsules

**Files:** `src/eggs/Capsule.tsx` and test, `src/screens/Rain/`, `core/settings.ts`

**Build**
- Two small capsules in the RAIN header, drawn by us, one red and one blue. They are a pair of toggle buttons named FULL DETAIL and CALM. Neither is on at first.
- Red, FULL DETAIL: every stream shows its label and every group its panel text, all at once.
- Blue, CALM: the rain slows to a third, streams dim, and labels and counts are hidden. Agents still run and are still read. The header says CALM for as long as it is on, so nobody mistakes it for a quiet day.
- An error, or a plugin that goes stale, still shows in CALM.
- Pressing the one that is on goes back to normal. The choice lasts until the app closes.
- The red is not the error colour, and each capsule has its name as text, so colour is never the only sign.

**Tests**
- Only one is on at a time, and both can be off.
- CALM hides the counts, and a failing plugin still shows its message.
- Both work by keyboard and have `aria-pressed`.
- With 60 sessions, FULL DETAIL has no overlapping labels: those that don't fit are left out.

**Done when:** tests pass, and both stay under the frame budget with 20 sessions.

## Job 17.3: White rabbit

**Files:** `core/rabbit.ts` and test, `src/eggs/Rabbit.tsx` and test, `src/ascii/art/rabbit-*.txt`

**Build**
- `pickRabbitSession(sessions: Session[], seen: Map<string, number>, now: number): string | null`: a session worth a look. First, one that ended in the last hour and hasn't been opened since. Then a running one using 90% or more of its context. Otherwise `null`, and no rabbit.
- Our own small white ASCII rabbit, two frames, at most 12×5. It hops across the rain to that session's group, sits for 10 seconds, then hops away.
- At most once every 20 minutes, never during start-up, and never for the same session twice.
- It is a real button named "Follow the rabbit to" and the session's title. Following it opens the session.
- With reduced motion it appears beside the group without hopping.
- In a light theme it takes the text colour, so it can still be seen.
- One setting, "Surprises", on by default, turns off the rabbit and the phrase.

**Tests**
- With nothing worth a look, `pickRabbitSession` gives `null`.
- An unopened session that just ended wins over one at 95% context.
- A session it already visited isn't picked again.
- With several screens in use, one rabbit appears, on the screen that has the session.
- Surprises off: no rabbit, and the phrase does nothing.

**Done when:** tests pass.

## Task 17.4: Find them (person)

Type the phrase, try both capsules, and leave the app open until the rabbit comes. Is each one still fun the third time? Is once every 20 minutes too often?
