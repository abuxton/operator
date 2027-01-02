# 17: Easter eggs

**Needs:** 05 and 15.8. **Spec:** section 5.8.

## Outcome

More surprises for people who know the film, beside the phrase that rains equipment (15.8): a white rabbit worth following, and a way out. The red and the blue pill wait for a later stage.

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

Not built as an easter egg. adam, 2027-01-02: the red and the blue pill are left for the stage in which Operator sends out agents (issue #125) **[adam]**. What each one does there is for the plan of that stage. The plan for the two views, every detail or a calm rain of sample data, is in this file's history.

The look planned here still holds: two small glass fuses of our own design, amber and violet, because the pills are a prop from the film. Each has its name as text.

## Job 17.3: White rabbit (built, PR 170)

**Needs:** 5.8. **Files:** `core/rabbit.ts`, `electron/rabbit-visits.ts` and tests, `src/eggs/Visit.tsx`, `e2e/rabbit-visit.spec.ts`

Job 5.8 builds the rabbit itself: one white character, for a session that is waiting for the person. This job is a rarer visit to a session that nobody is waiting on.

**As built**
- **Which session:** first an open one that finished its turn between 10 minutes and a day ago and wasn't opened in Operator since. Then an open one at 90% or more of its context. Otherwise no rabbit. The plan first said one that ended in the last hour, but those are mostly terminals that the person closed **[call]**.
- **How it looks:** in its agent's colour, and it says why it came, such as "DONE 12 MIN AGO" **[adam]**. White only ever means blocked.
- It hops in, sits above the session's title for 10 seconds, and goes. It stays while it is pointed at or has the focus. It goes early when the session is opened or begins to wait.
- **How often:** at most once every 20 minutes, 2 minutes after the start at the earliest, and never for the same session twice until Operator restarts.
- The main process decides for all windows, so there is one rabbit, on the screen that has the session. None comes while the computer is locked or that session's rain isn't on a screen.
- It is a real button, and its name has the words that it shows and the session's title. Pressing it opens the session. Screen readers are told once.
- In accessible mode and with Reduce motion it appears without hopping.
- The setting "Surprises" turns off this visit too. It leaves the rabbit of 5.8 alone, because that one says something the person needs to know.
- To see it at once: `OPERATOR_DEMO=1 OPERATOR_RABBIT_SOON=1 npm run dev`.

**Limits**
- Agents report the most context that a session has held, so after a compaction the figure can be too high.
- A session that the rain has no room for can use up a visit unseen.

## Job 17.5: A fuse for the update

**Needs:** 17.2. **Files:** `src/eggs/Fuses.tsx`, `src/screens/Settings/{About,UpdateChoice}.tsx` and tests

adam's, from a comment on the ticket (2027-01-01): updating should bring up the two pills, one to upgrade and one to stay. It uses the amber and violet fuses of 17.2 for the same reason as there. It waits with 17.2 for issue #125, because it needs the same fuses.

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

Ask for an out, once that is built, and leave the app open until the rabbit comes. Is each one still fun the third time? Is once every 20 minutes too often?
