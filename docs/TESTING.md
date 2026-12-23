# Testing

```bash
npm run typecheck   # TypeScript, strict
npm run lint        # ESLint, zero warnings allowed
npm test            # unit + headless simulation tests (Vitest)
npm run build       # production build
npm run test:e2e    # Playwright against the production build (needs Chrome; CI installs Chromium)
```

CI (`.github/workflows/ci.yml`) runs all five on every push.

## What is automated

| Suite | Files | What it proves |
|---|---|---|
| Unit | `tests/unit/core.test.ts` | fixed timestep gives the same tick count at 30–360 fps and under uneven frames; hitches are clamped; math helpers; springs stay stable down to 4 fps |
| Unit | `tests/unit/save.test.ts` | settings and bindings are validated and clamped; old saves migrate forward without losing progress; corrupt saves are repaired |
| Unit | `tests/unit/endless.test.ts` | what Evolve carries between sectors, wrong-way detection, the endless record and its achievements |
| Simulation | `tests/sim/movement.test.ts` | every ability against the real controller and physics: sprint ramp, stopping, steps, walls, jump arc, variable height, coyote time, jump buffer / bunny hop, double jump, air control, ceilings, slide timing and distance, slide boost cooldown, sliding under a 1 m gap and not standing up beneath it, downhill gain, slide-jump, dash distance / charges / recharge / gravity, **no tunnelling through a 0.2 m wall at dash speed from six start distances**, wall-run attach / duration / kick-off / same-wall lock / non-runnable walls, vault, moving-platform carry and velocity inheritance, rising platforms, moving walls shoving and crushing, **determinism** |
| Simulation | `tests/sim/chains.test.ts` | the seven movement chains as continuous state sequences with momentum preserved; ramps, steep slopes, ledge catches, void death and sub-0.5 s respawn |
| Simulation | `tests/sim/levels.test.ts` | for each level: the bot completes the main line **without dying**, the run is exactly reproducible, a clean run earns gold but not the hidden tier, three collectibles, ordered checkpoints, a hidden route, telegraph times ≥ 0.75 s, sane geometry |
| Simulation | `tests/sim/endless.test.ts` | a seed always gives the same run; sectors 1 to 12 of six seeds are finished by the bot **without falling**; the Fade, lives and what carries through a gate |
| Simulation | `tests/sim/hazards.test.ts` | hazard fairness, measured with the real entity code: Momentum crusher hall pass rate ≥ 35% and safe window ≥ 0.35 s at sprint pace, ≥ 20% at 8 m/s, ≤ 80% at any pace (still a challenge); every telegraphing lethal mover warns ≥ 0.5 s before moving; the laser run is cleared at sprint with input ±0.15 s early/late |
| End-to-end | `tests/e2e/game.spec.ts` | in a real browser, failing on **any console error**: boot → title → every menu; load → move with real key events → pause (simulation frozen) → resume → restart → finish → results → retry → main menu; settings and records persist across a reload; all three courses load, render and tick; leaving a level releases GPU resources; key rebinding with conflict handling |
| End-to-end | `tests/e2e/endless.spec.ts` | Play → ready → run → the next sector → out of lives → result → new run, then an ordinary course |
| End-to-end | `tests/e2e/gamepad.spec.ts` | the game on a gamepad alone, with `navigator.getGamepads` faked: title → menu → endless run, moves, jumps, looks, pauses, changes a setting, resumes, goes back |
| Unit | `tests/unit/touch.test.ts`, `challenge.test.ts`, `online-*.test.ts` | thumbs, taps and swipes under jitter and cancels; links that were cut, forged or come from another version; what the online service accepts and refuses, and that the game copes when it is gone |
| End-to-end | `tests/e2e/first-load.spec.ts` | the title before the game, an early press kept, a failed download retried and then reported |
| End-to-end | `tests/e2e/touch.spec.ts`, `online.spec.ts` | a run on an emulated phone, sideways and upright; the board, the streak and the silent fallback |

Current totals (23 December 2026): **987 unit and simulation tests, 61 end-to-end tests, all passing.**

## What automation cannot cover — manual checklist

Run this on real hardware with a mouse. *Status: not yet run by a person.*

Movement feel
- [ ] Mouse look feels immediate; no smoothing or acceleration; sensitivity setting behaves
- [ ] Sprint ramp, stopping distance and turning feel right at 60 Hz and at 144 Hz
- [ ] Slide entry, slide-jump, slide-landing; cannot stand under a low ceiling
- [ ] Dash feels powerful but controllable; charge display matches
- [ ] Double jump redirect; coyote time and jump buffer feel forgiving, not sticky
- [ ] Wall-run attaches when expected and never when not; kick-off direction is predictable
- [ ] Vault triggers on waist-high obstacles and never steals control
- [ ] Each of the seven chains can be performed deliberately

Body, camera, effects, audio
- [ ] Arms and legs read correctly in every state; nothing clips into the camera
- [ ] Camera roll, bob, landing dip and FOV change are comfortable; Reduce Motion works
- [ ] Speed lines, dash distortion, rings and sparks are readable, not noisy
- [ ] Every action has a sound; wind rises with speed; music swells with speed; volumes work

Levels (each)
- [ ] Completable on the main line by a newcomer; no blind deaths
- [ ] Hidden route reachable and hinted; all three shards obtainable
- [ ] Telegraphs are noticeable in time (collapsing bridge, split chute, crushers, blink platforms)
- [ ] Medal times feel right (gold = clean run, Shift = optimised)

Platform
- [ ] Pointer lock: Esc pauses, Resume re-locks (a second click may be needed right after Esc)
- [ ] Chrome, Edge, Firefox; Safari loads and plays
- [ ] 16:9, 16:10, 21:9 and a small laptop window
- [ ] Frame rate on each preset on the target laptop; Auto settles sensibly
- [ ] Tab switch / window blur pauses; returning does not fast-forward
- [ ] Private browsing shows the "progress will not be saved" notice and still plays
- [ ] Ghost of the personal best appears on the next run

## Render load (measured, software renderer, 1280×720)

| Level | Draw calls (High) | Triangles | JS heap |
|---|---|---|---|
| Training | 115 | 9.8 k | ~45 MB |
| The Awakening | 135 | 14.7 k | ~30 MB |
| Verticality | 129 | 9.8 k | ~30 MB |
| Momentum | 166 | 11.4 k | ~40 MB |

Frame-rate figures on the reference hardware have not been measured.

## Evolve (expansion)

`tests/sim/evolution.test.ts` covers slot freshness, the seeded spawner, each catch method, ability caps and diminishing returns, synergies, the run model and wall tunnelling at max speed. `GEN_SLOTS=1` enables `tests/sim/gen-slots.test.ts`, which regenerates slots. Three e2e tests drive Evolve with the real keyboard. Evolve balance is only bot-tested; manual playtesting is still on the checklist.

## Overhaul (power-ups, slashable world)

- `tests/sim/overhaul.test.ts` measures each ability's first level against the plain runner (`tests/sim/measure.ts`, the same scripted inputs on one test course).
- It also checks:
  - every evolution stage;
  - the new synergies;
  - each slashable kind's reward;
  - the Kinetic Chain;
  - usage-weighted Flux upgrades and the exploit guards;
  - that upgrades never take away the plain move;
  - that the base simulation (the reference runs) is untouched.
- The real-keyboard e2e "slashable world" test runs Training's last plaza with an evolved blade.
- Upgraded builds are not covered by the autopilot: it follows a fixed plan tuned for the base simulation (no upgrades). Hand-play upgraded runs on every course, and note where jump height or speed shortcuts or breaks a section.

## Phase 3 (the world evolves with you)

- `tests/sim/phase3.test.ts`:
  - the Director: eight dimensions, progress caps, upgrades raise traversal/ability/density, deaths ease them, at most 0.12 per second of change, tiers decided before an encounter is in view, forced tiers, recovery after a set piece, easing after a death, determinism;
  - every section crossed by its own line at tier 0 and tier 2;
  - mechanisms: the glass seal (blocked until cut, open after), the conduit (gate off for the attempt, back on respawn), the drawbridge chain, the energy core's Overcharge in Evolve (8 s, listed with its countdown, removed and undone after) and nothing in Pure;
  - several temporary effects at once keep their own clocks; permanent upgrades never appear in the effects list;
  - every course is at least 1.7× its pre-Phase-3 length and its line clears every encounter at the hardest tier; the Director escalates through Awakening in the base simulation.
- `tests/sim/stamina.test.ts`: the full pace is unchanged, the sprint ramp, about 5 s of sprint and the lockout, regeneration, respawn refill, Endurance levels and Overcharge.
- `tests/unit/no-flicker.test.ts`: the speed-line and streak classes are gone and no shader steps a pattern with `floor(uTime…)`, re-rolls grain with `fract(uT…)`, scrolls the sky grid, pulses the floor or scans the towers.
- e2e: the Surge test reads the active-effects panel (name, a falling countdown, gone after expiry).
- Not covered by automation: how sprint and stamina _feel_ in hand-play, whether the Director's escalation feels right to a person, and frame rate on a real GPU.
