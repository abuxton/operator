# 16: Load sounds

**Needs:** 05. **Spec:** section 5.5.

## Outcome

Operator sounds like a machine from 1999 when it boots and when a screen loads, and one click silences it.

## Approach

Every sound is generated with the Web Audio API from a short recipe of oscillators, noise and envelopes. That avoids copyright questions and audio files, and lets a sound last exactly as long as the animation it goes with. The rain already announces its phases, so sound listens to those and nothing else needs to know about it.

## Out of scope

Audio from the film, or anything sampled from it. Music. Speech. Alerts when an agent finishes. Custom sound packs.

## Job 16.1: Make and play the sounds

**Files:** `src/sound/{recipes,player}.ts` and tests, `src/shell/TitleBar.tsx`, `src/screens/Settings/`, `core/settings.ts`, `electron/window.ts`

**Build**
- `recipes.ts`: `boot`, `load` and `settle`, each a pure function `(opts: { durationMs: number; seed: number; steps?: number }) => SoundEvent[]`, where `SoundEvent` has `atMs`, `durationMs`, `wave: 'sine' | 'square' | 'sawtooth' | 'noise'`, `fromHz`, `toHz` and `gain`.
- `createPlayer(ctx: AudioContext, settings)` with `play(name, opts)`, `stop(fadeMs)` and `setVolume(v)`. One sound at a time: a new one fades the last over 60 ms. A limiter keeps the peak at or below -12 dBFS at full volume.
- `load` varies with its seed, so moving about doesn't sound like a loop.
- Boot starts without a click: set `autoplayPolicy: 'no-user-gesture-required'` for the main window only.
- Settings: sound on (default on) and volume 0 to 100 (default 30). The title bar has a mute button with `aria-pressed`. Muting takes effect at once.
- If the computer has no audio device, or audio fails, the app carries on in silence and logs it once.
- A sound row on the `/?rain-lab` page plays each one.

**Tests**
- Every recipe ends within its `durationMs`, for 100 seeds. All gains are between 0 and 1, and all frequencies between 40 and 8,000 Hz.
- `settle` with 30 screens gives 8 clunks. With 0, none.
- With a fake audio context: playing twice leaves one sound active. Muted, `play` creates nothing.
- Hidden window, wall window, refresh, and load with reduced motion: no sound.
- Skipping boot fades it within 100 ms.
- An audio context that throws doesn't stop the app starting.

**Done when:** tests pass, and all three sounds can be heard on the lab page.

## Task 16.2: Listen (person)

Try it on speakers and headphones for a day. Which one gets annoying first? Say what to change, or drop.
