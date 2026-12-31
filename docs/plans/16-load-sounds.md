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
- `recipes.ts`: port `boot`, `load` and `settle` from `prototypes/matrix-look/sound.js` on branch `claude/project-thread-kgiv1c`. Each is `(ctx: BaseAudioContext, out: AudioNode, at: number, opts) => void`, so the same code plays live and renders offline for tests. `load` takes `{ screen: number }`, which picks its note. `settle` takes `{ sessions: number; durationMs: number }`: at most 12 clacks, spread so the last one lands within `durationMs`.
- `createPlayer(ctx: AudioContext, settings)` with `play(name, opts)`, `stop(fadeMs)` and `setVolume(v)`. One sound at a time: a new one fades the last over 60 ms. A limiter keeps the peak at or below -12 dBFS at full volume.
- Boot starts without a click: set `autoplayPolicy: 'no-user-gesture-required'` for the main window only. The prototype has to wait for a tap because browsers block sound before one, so check in a packaged build that Electron doesn't.
- Settings: sound on (default on) and volume 0 to 100 (default 60), applied as `(volume / 100) ** 1.6`, so the default is a bit under half gain. The sidebar has a mute button with `aria-pressed`. Muting takes effect at once.
- If the computer has no audio device, or audio fails, the app carries on in silence and logs it once.
- A sound row on the `/?rain-lab` page plays each one.

**Tests**
- Rendered in an `OfflineAudioContext` (Playwright, since Node has none): boot is silent by 2.7 s, no recipe is silent throughout, and none goes over -12 dBFS after the limiter.
- `settle` with 60 sessions gives 12 clacks, all within 1.3 s. With 0, none.
- Two screens give different notes from `load`, and the same screen always gives the same one.
- With a fake audio context: playing twice leaves one sound active. Muted, `play` creates nothing.
- Hidden window, wall window, refresh, and load with reduced motion: no sound.
- Playwright, with no click or key press: the audio context is running during boot.
- Skipping boot fades it within 100 ms.
- An audio context that throws doesn't stop the app starting.

**Done when:** tests pass, and all three sounds can be heard on the lab page.

## Task 16.2: Listen (person)

Try it on speakers and headphones for a day. Which one gets annoying first? Say what to change, or drop.
