# 13: Stream shorthand

**Needs:** 05. A nice-to-have. **Spec:** section 5.2 (shorthand).

## Outcome

Someone who knows the code can read what a stream is from its characters. To everyone else it is just rain.

## Approach

All characters already come from `glyphsFor(target)`. This gives it the row as well, and changes what it returns. The code has to be learnable, so it is short, always in the same order, and written once in a table that also produces the in-app key.

The main stream of each session carries the full code. Its other streams start with one character for their kind, then the first letters of their label.

Since job 5.8, the top of each session's five columns already says the agent, where it runs, its state, what it is doing and how full its context is. Look at this table again before starting: the code only needs what those marks don't say.

A starting proposal, for adam to change. Reading down from the head of a main stream:

| Position | Says | Example |
|---|---|---|
| 1 | Agent: its sigil | `C` |
| 2 | Platform: `>` CLI, `□` desktop, `°` cloud, `¦` IDE | `>` |
| 3 | Kind: `#` coding, `?` research, `!` review, `"` chat | `#` |
| 4 | Context used, in tenths | `6` |
| 5 to 7 | First three letters of the project, in lower case | `ope` |
| 8 | Always `:`, the end of the code | `:` |

The other streams: `⚒` tools, `≡` files, `◊` subagent, `✦` skill, then three letters of the subagent's or skill's name, then `:`.

Ordinary rain characters follow. The code repeats every 16 rows.

## Out of scope

Codes for anything except sessions. Custom codes.

## Task 13.1: Agree the code (person)

Change the table above until it feels right. The characters are the fun part.

## Job 13.2: Write it into the rain

**Files:** `core/shorthand.ts` and test, `src/rain/{glyphs,draw}.ts`, `src/ascii/Key.tsx`

**Build**
- `encode(session: Session, agentSigil: string): string`, `encodeThread(thread: ThreadRecord): string` and `decode(code: string): Partial<…> | null`, all from one table.
- Latin letters and digits stay as they are. Other scripts use a stable hash to three characters.
- `?` on the RAIN screen shows the key. A setting turns shorthand off.

**Tests**
- `decode(encode(s))` gives back agent, surface, kind and tenth for every demo session.
- 100% of the context shows `9`. Unknown shows `-`.
- Every character is in both of the rain's character sets, or can be drawn in both.

**Done when:** a person using the key can name three streams correctly.
