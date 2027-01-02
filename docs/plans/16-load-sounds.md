# 16: Load sounds

**Needs:** 05. **Spec:** section 5.5.

## Outcome

Operator sounds like a machine from 1999 when it boots and when a screen loads, and one click silences it.

## Approach

Every sound is generated with the Web Audio API from a short recipe of oscillators, noise and envelopes. That avoids copyright questions and audio files, and lets a sound last exactly as long as the animation it goes with. The rain already announces its phases, so sound listens to those and nothing else needs to know about it.

Reviewed on 2027-01-02, and built the same day (#165). What the review changed is in the job below.

## Out of scope

Audio from the film, or anything sampled from it. Music. Speech. Alerts when an agent finishes. Custom sound packs.

## Job 16.1: Make and play the sounds

**Files:** `src/sound/{recipes,player}.ts` and tests, `src/shell/Sidebar.tsx`, `src/screens/Settings/`, `core/config.ts`

**Build**
- `recipes.ts`: port `boot`, `load` and `settle` from `prototypes/matrix-look/sound.js` on branch `claude/project-thread-kgiv1c`. Each is `(ctx: BaseAudioContext, out: AudioNode, at: number, opts) => void`, so the same code plays live and renders offline for tests. `load` takes `{ screen: number }`, which picks its note. `settle` takes `{ sessions: number; durationMs: number }`: at most 12 clacks, spread so the last one lands within `durationMs`.
- `createPlayer` in `player.ts` has `play(name, opts)`, `stop()` and `setVolume(gain)`. One sound at a time: a new one fades the last over 60 ms. A fixed curve, not a compressor, keeps the peak at or below -12 dBFS at full volume, so that it is certain. Between sounds the audio is suspended, because a running one keeps the audio device and some of the processor busy.
- Boot starts without a click. Browsers block sound before one, but Electron doesn't, so `electron/window.ts` needs no change. A window test and the test of the packaged app check it.
- Opening the audio can hold up the window, by about 0.3 s on GitHub's Mac. So the start-up's two seconds and its sound begin when it is first drawn, not when the page loads.
- After a start-up that ran to its end, the first screen has no sound of its own, so that the hum rings out. After one that was skipped it does.
- Accessible mode is silent and has no SOUND button, so that nothing plays over a screen reader. Nothing sounds while the computer is locked.
- Settings: sound on (default on) and volume 0 to 100 (default 60), applied as `(volume / 100) ** 1.6`, so the default is a bit under half gain. The sidebar has a mute button with `aria-pressed`. Muting takes effect at once.
- If the computer has no audio device, or audio fails, the app carries on in silence and logs it once.
- SETTINGS has a section Sound, with the switch, the volume and a button to hear each sound. The `/?rain-lab` page shows the same section.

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
