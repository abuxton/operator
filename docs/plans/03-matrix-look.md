# 03: Matrix look and adjustable colours

**Needs:** 01. **Spec:** section 5.

## Outcome

Every screen loads as falling characters that resolve into the screen, every stream is a link, ASCII art runs through the app, and the person can change the colours to anything readable.

## Approach

The rain is a pure simulation with a thin canvas drawing on top. The simulation takes a seed and a time step, so its behaviour is tested without a browser and looks the same every run. Colours come from one function that turns two chosen colours into the whole palette, which is also where contrast is guaranteed. Build the palette first, so nothing is ever drawn in a fixed green.

## Out of scope

The live workload screen (05). Shorthand (13). Sound (16).

## Job 3.1: Palette and Appearance settings

**Files:** `core/palette.ts` and test, `src/theme/{applyPalette.ts,base.css}`, `src/screens/Settings/Appearance.tsx`, `core/settings.ts`, `eslint.config.js`

**Build**
- `derivePalette(input: { accent: string; background: string }): { tokens: Record<Token, string>; adjusted: boolean }`. Tokens: `bg`, `panel`, `panel-hover`, `border`, `text`, `text-dim`, `accent`, `accent-text`, `on-accent` (text on an accent fill), `rain-head`, `rain`, `rain-dim`, `error`, `warning`, `ok`. They are applied as `--op-<token>` on the root element, replacing the fixed Phosphor values that 01 put in `src/theme/tokens.css`.
- `agentColor(accent: string, background: string, index: number): string`: index 0 is the accent itself, even when that is red. Others are hue shifts either side of it (+42° and -48° for indexes 1 and 2, as in the prototype), never within 20° of red. A near-grey accent such as Bone has no useful hue, so the others get a blue-green and an amber instead. At least 3:1 against `bg` in the rain, and 4.5:1 where the colour is used for text. An agent's `index` is the order it was first seen, kept in settings, so adding one doesn't recolour the others.
- `contrast(a: string, b: string): number`, the WCAG formula.
- Presets (accent on background): Phosphor `#00ff41` on `#030a05`, Amber `#ffb000` on `#0c0700`, Ice `#5ce1ff` on `#02080c`, Ultraviolet `#b48cff` on `#07040e`, Ember `#ff5a4d` on `#0d0303`, Bone `#e8e6df` on `#0a0a0a`.
- Settings from spec section 5.4: preset, custom accent and background, per-agent colour, glow, scanlines, rain speed and density, rain on or off. Changes preview live.
- Match the prototype (`prototypes/matrix-look/app.js` on branch `claude/project-thread-kgiv1c`): a preset sets accent and background and clears per-agent colours. Changing accent or background shows the preset as Custom and keeps per-agent colours. MATCH AGENTS TO THE ACCENT clears them. Agents without their own colour follow the accent.
- The preset shown is worked out from the two colours, not stored, so the two can't disagree.
- Ranges and defaults: glow 0 to 100 (60), rain speed 20 to 220% (100), rain density 60 to 160% (100), scanlines on, falling rain on. A light background forces glow to 0 without changing the saved value.
- When `adjusted` is true, show "Text uses a lighter or darker shade of this accent so it stays readable." under the pickers.
- PLAY THE START-UP AGAIN replays the boot from job 3.4 once that exists.
- `scripts/check-style.mjs`, run in `lint`, refuses hex and `rgb()` colours in `src/**/*.{ts,tsx,css}` outside `src/theme/`. ESLint can't read CSS without a new dependency.

**Tests**
- For every preset, and for 200 seeded random pairs: `text`, `text-dim` and `accent-text` each have at least 4.5:1 against both `bg` and `panel`.
- `derivePalette({ accent: '#001a00', background: '#000000' }).adjusted` is true.
- A white background gives dark text at 4.5:1 or better.
- `error` and `accent` differ for Ember.
- `agentColor` for indexes 0 to 5 gives six different colours in every preset, including Ember and Bone.
- `agentColor(accent, bg, 0)` is the accent for every preset.
- Picking a preset clears per-agent colours. Changing the accent keeps them and moves every other agent's colour.
- An invalid saved colour falls back to Phosphor.

**Done when:** all presets and one custom pair recolour the whole window without a restart.

## Job 3.2: Rain engine

**Needs:** 3.1. **Files:** `src/rain/{engine,glyphs,draw}.ts` and tests

**Build**
- `createRain(opts: { columns: number; rows: number; targets: StreamTarget[]; seed: number; mode: 'load' | 'strip' | 'live' }): RainState`, `stepRain(state: RainState, dtMs: number): RainState`, `targetAtColumn(state, column): StreamTarget | null`, `phase(state): 'falling' | 'resolving' | 'settled'`, `settle(state): RainState`, `markReady(state): RainState`.
- Phase times and the "keep falling until data arrives" rule as spec section 5.2.
- `glyphsFor(target: StreamTarget): string` is the only source of characters. Default: patch-bay marks we draw, digits and code punctuation. This job first shipped with half-width katakana, which ticket 05 replaces.
- `drawRain(ctx, state, palette, glow)`: characters pre-drawn once per colour into an off-screen atlas, then copied. The head is `rain-head` and the tail fades to `rain-dim`.
- Each stream repeats its trail over a faint resting column, as spec section 5.2.
- DotGothic16 is bundled by 01. Once nothing uses it, remove it and its notice.

**Tests**
- 3 targets and 30 columns: every column has a target, and each target has at least 9.
- 50 targets and 10 columns: the 10 heaviest are shown.
- No targets: no streams and no error.
- After 900 ms without `markReady` it is still falling. With it, resolving; 500 ms later, settled.
- The same seed and steps give the same state. One 1000 ms step ends in the same phase as ten of 100 ms.
- `targetAtColumn` outside the grid is `null`.

**Done when:** the tests pass, and a development page at `/?rain-lab` shows the three modes with sliders and a frame-cost readout under 4 ms median (spec section 5.7).

## Job 3.3: Screen loading and the rain strip

**Needs:** 3.2. **Files:** `src/rain/{RainLayer,RainStreams}.tsx`, `src/rain/targets.ts`, `src/shell/App.tsx`, `e2e/rain.spec.ts`

**Build**
- `<RainLayer>` wraps each screen's content. From inside, a screen calls `useStreamTargets(targets: StreamTarget[], { ready = true, strip = true })`. The rain falls until `ready`, so a screen that never calls it never settles. `strip: false` is for a screen that shows its own streams. `sectionTargets({ elementId: 'Label' })` makes targets for a simple screen.
- Clicks during the fall, Escape, reduced motion, hidden window and refresh behave as spec sections 5.2 and 5.7.
- The strip has one real button per target, one Tab stop, arrow keys to move, the label as its accessible name and tooltip.
- Until 04, Settings and Plugins register their sections as targets. RAIN is a stand-in whose streams open the other screens, which 05 replaces.

**Tests**
- Playwright: opening Settings shows the falling phase, then the settled one. Clicking a strip stream moves focus to its section.
- Playwright with reduced motion on: the screen is there on the first frame.
- Going to another screen mid-fall leaves no running animation behind (one active frame loop at most).
- New data on a settled screen doesn't restart the fall.

**Done when:** all pass, and the sidebar responds during a fall.

## Job 3.4: ASCII kit and boot sequence

**Needs:** 3.1. **Files:** `src/ascii/{Ascii,Bar,Spark,Capsules,Boot}.tsx` and tests, `src/ascii/solids.ts`, `src/ascii/art/*.txt`, `scripts/check-style.mjs`

**Build**
- Every piece is a `<pre aria-hidden>` with a text alternative.
- `bar(value: number, width: number): string` and `spark(values: number[]): string` from block characters.
- Turning solids, as in the prototype: the start-up, one header per screen, empty states, and `capsules` for confirming a destructive action. Still `.txt` art: `error`, `loading`, `stale`. Ticket 21 replaces the start-up and confirmation solids. The confirmation's two buttons are always labelled in words, e.g. DELETE and CANCEL, with CANCEL focused.
- Boot runs once per launch, for at most 2 s. Any key or click skips it. It is off with reduced motion.
- `check-style.mjs` also checks the art: at most 80×16, no tabs, no trailing spaces, printable characters only.
- All art is original (spec section 3).

**Tests**
- `bar(0.61, 8)` is `▮▮▮▮▮▯▯▯`. `bar(-1, 4)` and `bar(NaN, 4)` are `▯▯▯▯`. `bar(2, 4)` is `▮▮▮▮`.
- `spark([])` is an empty string. `spark([5, 5, 5])` is three equal characters.
- `check-style` fails on an 81-column file.

**Done when:** each piece is visible on the `/?rain-lab` page in every preset.

## Task 3.5: Judge the look (person)

Open the app, try the presets and the effect sliders, and say what to change. Taste is the acceptance test here. Do this before 04 builds on it.

## Watch for

- A light custom background: glow should fade out, not make grey smudges.
- A window dragged between 1× and 2× displays must redraw sharply.
- A very narrow or very tall window: columns are recalculated, with no stretched characters.
