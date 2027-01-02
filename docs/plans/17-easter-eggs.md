# 17: Easter eggs

**Needs:** 05 and 15.8. **Spec:** section 5.8.

## Outcome

More surprises for people who know the film, beside the phrase that rains equipment (15.8): a pair of fuses that change how much you see and come back for an update, a white rabbit worth following, and a way out.

## Approach

Each one is a nod, not a copy. The repo is public and the film is copyrighted, so the drawings, movement and words are ours, and no egg restages a scene. Each also does something useful, so they stay fun after the first time. They use the rain engine and the ASCII kit as they are.

Sounds: a recipe goes in `src/sound/recipes.ts`, and `play` comes from `SoundContext` in `src/sound/useSound.ts`.

## Out of scope

Shots, characters, dialogue, music or sound from the film. Saying the phrase aloud, which waits for voice control. A list of the eggs in the app.

## Ideas to fill out later

- "Teach me", adam's, from 2027-01-01. What it does is still open. Nothing is built before adam has said.

## Job 17.1: The phrase and the kit drop

Moved to ticket 15, job 15.8: adam wants it in the skills search (2027-01-01).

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
- The setting "Surprises" from 15.8 turns off this visit too. It leaves the rabbit of 5.8 alone, because that one says something the person needs to know.

**Tests**
- With nothing worth a look, `pickRabbitSession` gives `null`.
- An unopened session that just ended wins over one at 95% context.
- A session it already visited isn't picked again.
- With several screens in use, one rabbit appears, on the screen that has the session.
- Surprises off: no visit. A waiting session still has its rabbit.

**Done when:** tests pass.

## Job 17.5: A fuse for the update

**Needs:** 17.2. **Files:** `src/eggs/Fuses.tsx`, `src/screens/Settings/{About,UpdateChoice}.tsx` and tests

adam's, from a comment on the ticket (2027-01-01): updating should bring up the two pills, one to upgrade and one to stay. It uses the amber and violet fuses of 17.2 for the same reason as there. Not built before adam says so.

**Build**
- It shows only when there is a newer version, and only after the person presses UPDATE in About, or the version notice in the sidebar. It never appears by itself.
- Two fuses side by side, with what each does in plain words under it. Amber: "UPDATE TO 0.2.0". Violet: "STAY ON 0.1.1". The film's words aren't used. Under them: what changes, and WHAT'S NEW.
- Amber does what that copy of Operator can do: a clone updates itself as today. One from Homebrew shows the command to copy, and a downloaded one opens its page. It says which before it is pressed.
- The amber fuse lights and the streams rise, for a second at most, and the update doesn't wait for it. The violet one dims, and everything is as it was. STAY doesn't ask again until the person presses UPDATE or a newer version is out.
- Escape is STAY. Neither fuse is chosen in advance.
- With Surprises off there are two plain buttons with the same words. With Reduce Motion and in accessible mode nothing moves.

**Tests**
- Each of the three kinds of copy: amber does only its own thing.
- STAY and Escape change nothing on disk except that this version isn't offered again by the notice.
- An update that fails shows its reason, as today.
- Keyboard only, and the accessibility scan.

**Done when:** tests pass, and somebody who has never seen the film knows what each fuse does.

## Job 17.6: An out

**Needs:** 15.8 and 16.1. **Files:** `core/eggs.ts` and test, `src/eggs/LineOut.tsx` and test, `src/sound/recipes.ts`, `src/ascii/art/line-out.txt`, `core/api.ts`, `electron/main.ts`

adam's, from the same comment: "Operator, I need an out" plays the sound of a phone call, and then Operator closes, with the connection closing in ASCII. Not built before adam says so.

**Build**
- Typed into the skills search after "Operator, I need…", on Return: the words are `an out`, or `out`. Nothing is sent to skills.sh.
- What shows is our own switchboard from the start-up art, and not a phone box or anyone in one: a lamp lights, the cords come out of the board one by one, and the lamp goes dark. Then "LINE CLOSED. Your agents carry on." About 4 seconds.
- The sound is ours too, made like those of ticket 16: two rings, a click, and a tone that falls away. Nothing is sampled or copied from the film. It follows the sound switch and the volume, so muted means silent.
- Then Operator quits in the usual way, with every wall and the menu bar icon. Notes that are still being saved are saved first.
- Until the line closes, Escape, a click or STAY ON THE LINE stops it, and nothing has happened. STAY ON THE LINE has the focus from the start.
- With Reduce Motion and in accessible mode: one still picture, and the same time to stop it. A screen reader hears "Operator closes in 4 seconds. Press Escape to stay."
- With Surprises off, the words are an ordinary search.

**Tests**
- `an out`, `An out!` and `out` match. `an outline`, `out of office replies` and `an out of memory helper` don't.
- Escape at any moment leaves the app open, with the same words in the line.
- A note typed just before is there after the next start.
- Muted, no sound is made.

**Done when:** tests pass, and nothing in it looks or sounds taken from the film.

## Task 17.4: Find them (person)

Try both fuses, ask for an out, and leave the app open until the rabbit comes. Is each one still fun the third time? Is once every 20 minutes too often?
