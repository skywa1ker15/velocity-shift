# feature/world-variety: report and integration interface

Branch: `feature/world-variety`. Base: `main` @ `6abeb26`. The commit hash is in the hand-off message.
Scope: level design, environments and worlds, combat and destruction (placement and behaviour), and a new comic-event module.
Specialists working at the same time: VFX (`integrate/reference-feel`), and 3D geometry and architecture (`feature/geometry-architecture`).

## 1. Why the levels felt the same (audit)

- **One template for every second half.** All nine courses continue their original act with the same `Course` section library (`src/levels/sections.ts`). They mostly use the same calls in a similar order: runway, hurdles, gaps, turn, drawbridge, pillarHall, laserGate, breakWall, splitRoute, finale. Every course also ends with the same `finale()` plaza.
- **The dressing is identical and deterministic per section.** `Course.scenery()` places two monoliths, a ring and a strip from `k % n`, with no randomness. Runways, pillar halls and turns each lay the same avenue of columns, lintels and banners every 8 to 12 m. Only the material palette changes between levels, so the silhouettes repeat everywhere.
- **No places, only sections.** Nothing describes what kind of place a stretch is (city, industry, ruins, open sky). Density, spacing, height and the use of each side never vary.
- **No landmarks.** There are no large, unique structures to remember a run by.
- **Few destructibles beside the line, all alike.** The slashable world (`gameplay/slashables.ts`) places single objects in five patterns. Hand-placed breakables exist only in some sections. No destructible behaves as a group, so there are no chains or collapses.
- **Universe scenery (`multiverse/Scenery.ts`) is the one per-run source of variety**, and it sits far from the line.

## 2. What changed (player-visible)

- **A composed world on every course** (`src/levels/world/`). Training keeps its hand-made gym. The course's reference line is cut into _stretches_. Each stretch is one of ten districts: dense city, rooftop run, industrial yard, floating fragments, grand architecture, narrow passage (canyon), open space, vertical works (scaffold), broken ruins and engine room.
  - Districts are chosen from the level's own weighted mix by a `VarietyPool`. It never repeats a district straight away, penalises recent ones and repeated pairs, and gives each stretch its own length.
  - Each district has a kit of structure builders with per-structure dimensions. Density swells and thins along the course on a seeded rhythm. The district decides how the sides are used: both, one, or mirrored for a passage.
  - Each stretch also gets one feature over or across the line (a sky bridge, gantry, arch, halo or walkway). A threshold gate marks each change of district.
- **Landmarks.** Three to six per course, from the level's own list with no repeats: a colossus astride the course, a broken halo, a tower frozen mid-collapse, a mega-arch, layered sky bridges, a haloed spire, a stair to nowhere, a giant comic page, a turbine and a slab cascade.
- **Level identities** (`identity.ts`). Each course has its own district mix, landmark list, prop mix, density, rhythm and landmark and set-piece rates. Tests require any two courses to differ by more than 0.35 in their share of length per district (an L1 distance), and to pass different landmark sequences.
- **Destructible prop groups.** Eleven archetypes are composed from existing breakable kinds: crate stack, crate pile, barricade, colonnade, glass row, sign row, pylon cluster, container stack, pillar row, target row and relic shrine. Each archetype is a group with a behaviour: collapse, topple, shatter, scatter, swing, split or burst.
  - They stand at blade range beside the line (1.4 to 2.15 m out), so they can be smashed or cut while running, jumping or wall-running. The reference line's body never touches them.
- **Destruction set pieces.** A _domino hall_ is a colonnade of 7 to 9 columns that topple ahead of you once you hit the first. There is also a _glass corridor_, a _smash gauntlet_ and a _crate fort_.
- **Comic events** (`src/comic/`). Contextual lettering for long jumps and airtime, sustained speed, destruction bursts, sword chains, trick chains, cascades and hard landings. It uses four intensity tiers, cooldowns, fatigue and word memory (see §5).

The geometry the runner touches is untouched. Solids, entities, checkpoints, triggers, the bot line and the finish are identical to `main`, and a test checks this. Reference times, medals, slot files and layout versions are therefore unchanged, and `npm run gen:slots` is not needed.

## 3. Files

**New (mine):**

- `src/levels/world/pool.ts`: `VarietyPool` (weighted picks with recency, pair and min-gap rules), `rhythm`.
- `src/levels/world/space.ts`: keep-out volumes (line, floors, moving things, checkpoints, finish) in a grid, and the reference line as frames.
- `src/levels/world/dresser.ts`: builds decor structures in line-local space, keeping all of a structure or none of it. Budget for moving pieces.
- `src/levels/world/districts.ts`: ten districts, their kits, features and threshold gates.
- `src/levels/world/landmarks.ts`: ten landmarks.
- `src/levels/world/identity.ts`: per-level identities.
- `src/levels/world/props.ts`: prop archetypes, behaviours, placement rules (`Placer`).
- `src/levels/world/compose.ts`: `composeWorld()` and the `WorldPlan` type.
- `src/levels/world/cascade.ts`: `DestructionCascade` (tick side) and `BREAK_PROFILES` (render-side parameters).
- `src/levels/world/WorldRuntime.ts`: run-time glue for one loaded course (cascade, comic director, lettering layer).
- `src/comic/ComicDirector.ts`, `src/comic/words.ts`: scoring and governance, original word bank.
- `src/comic/ComicLayer.ts`, `src/comic/comic.css`: the lettering overlay.
- Tests: `tests/unit/levels-world-pool.test.ts`, `tests/unit/levels-comic.test.ts`, `tests/sim/levels-world.test.ts`, `tests/e2e/levels-world.spec.ts`.
- Screenshots: `docs/world-variety/screens/*.jpg`.

**Changed, own area (levels):**

- `src/gameplay/slashables.ts`: `withSlashables()` now ends with `composeWorld(...)`. It takes an optional `levelId`, which by default is looked up from the seed in the registry, so existing callers (Game.ts, `tests/sim/course.ts`) are unchanged.
- `docs/LEVEL_AUTHORING.md`: a section on the composed world.

**Shared `src/app/Game.ts`:** small additions only, each marked `// world-variety`. No existing line was changed or reordered.

| Where                                                          | What                                                                                                                                                                            |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| imports                                                        | `WorldRuntime`; type-only `ComicCategory`, `Tier`                                                                                                                               |
| fields (after `breaks`)                                        | `private world = new WorldRuntime();`                                                                                                                                           |
| `clearLevel()` first line                                      | `this.world.detach();`                                                                                                                                                          |
| `loadLevel()` after `wireSim`                                  | `this.world.attach(this.sim, data, entry.meta.seed, this.renderer.canvas);`                                                                                                     |
| `tick()` after `sim.tick(inp)`                                 | `this.world.tick(sim);`                                                                                                                                                         |
| `frameLevel()` after `view.update`                             | `this.world.frame(dt, camera, w, h, this.motion, this.settings.reduceMotion)`                                                                                                   |
| `debugAdvance`, `debugStep`, `debugBot` loops after `sim.tick` | `this.world.tick(...)` (the debug loops keep cascades and comic scoring in step with the real loop)                                                                             |
| new debug hooks (block before `debugFx`)                       | `debugWorld()`, `debugWorldGroups()`, `debugWarp(checkpoint)` (stand at a checkpoint facing along the course, autopilot resynced), `debugComic(category, tier, word?, anchor?)` |

**Not touched:** `src/fx/*`, `src/render/*` (including `LevelView`, `geometry.ts`, `convex.ts`, `BreakableView`), `src/multiverse/*`, `src/camera/*`, `src/core/*`, `src/settings/*`, `src/gameplay/Simulation.ts`, `src/levels/types.ts`, the evolution code and slots, and the registry.

**Lead-approval files:** none changed. No new `BreakableKind` was added; the props reuse existing kinds.

## 4. Destruction behaviours

`DestructionCascade` runs on the tick side and is deterministic. When a member of a group breaks (by blade, body or Evolve area cut), the rest of the group is scheduled on the simulation tick clock (`CASCADE_TIMING`):

| behaviour | what follows                                                                      | timing (ticks at 120 Hz)               |
| --------- | --------------------------------------------------------------------------------- | -------------------------------------- |
| collapse  | every piece stacked above the broken one, bottom to top                           | 10, then +9 each                       |
| topple    | the rest of the row, one after another, in the direction the player is travelling | 14, then +20 each (about running pace) |
| shatter   | outward from the hit, both ways                                                   | 3, then +4 per rank                    |
| scatter   | the whole pile                                                                    | 3, then +2                             |
| swing     | neighbours, then theirs                                                           | 22, then +22                           |
| split     | nothing (a single clean cut)                                                      | n/a                                    |
| burst     | the rest at once                                                                  | 8                                      |

Followers break through `sim.cutObject(i, 'body')`, so stats, points, `break` events, BreakableView debris, audio and Evolve all see ordinary smashes. The cascade clears itself when the tick count goes back (a restart). Replays and ghosts are not affected, because ghosts record positions only.

## 5. The comic event system

`ComicDirector` (pure, `src/comic/ComicDirector.ts`) receives:

- `sample()` every tick: grounded, horizontal speed, position, velocity, wall-run, dash;
- `move()` from `MoveEvents`: jump, double jump, dash, wall-run, wall jump, slide, vault;
- `landed()`, `broke()` from `SimEvents.break` (with the cut chain, air and wall flags), and `cascade()` from the cascade.

What it scores:

| category | score                                                                      | tiers 1 / 2 / 3 / 4                                       |
| -------- | -------------------------------------------------------------------------- | --------------------------------------------------------- |
| jump     | distance / 7 + airtime × 0.7 + air tricks × 0.6                            | 2.2 / 3.0 / 4.2 / 6.0 (a 4 m hop scores about 1.2)        |
| speed    | horizontal speed held, never a dash burst                                  | (none) / 15.5 m/s for 0.8 s / 19 for 0.6 s / 24 for 0.5 s |
| smash    | breaks in a 2.5 s window                                                   | 1 (only after 4 s of quiet) / 3 / 5 / 8                   |
| slash    | cut chain + 1 in the air + 1.5 on a wall                                   | 1 / 3 / 5 / 8                                             |
| trick    | distinct moves + 0.35 × all moves in a chain (ends after 1.2 s of nothing) | 3.4 / 4.4 / 5.6 / 7.2                                     |
| cascade  | pieces that came down                                                      | 2 / 3 / 5 / 8                                             |
| land     | impact speed                                                               | (none) / 16 / 22 / 28 m/s                                 |

How callouts are governed:

- a cooldown per category (1.4 to 9 s);
- **fatigue**: each callout adds 1, or 1.5 if it does not top the category's last one, and fatigue decays by 1 every 12 s. The category's minimum tier is 1 + floor(fatigue). Repeating the same move gets praised two or three times and then not again until it is bigger or time has passed.
- a 0.5 s global gap that only a higher tier may break; it then `replaces` the smaller callout;
- a cooling category may still speak to escalate (3, 5 and then 8 breaks in one burst);
- no word returns while it is among the last 8 used.

Example outputs:

- a 19 m double-jump gap: `jump` tier 2 or 3, "SOARING!" or "WOW!", with the caption "19 M";
- a 26 m launch-pad flight with tricks: tier 4, "ORBITAL!";
- smashing a crate fort: "KRAK!", then "SMASH!" ("3 DOWN"), then "KA-BLAM!" ("5 DOWN");
- a sword chain of 5 cut in the air: "CLEAVE!" ("x5");
- a wall-run, wall-jump and double-jump chain: "SICK!" or "UNREAL!" ("7-MOVE CHAIN");
- a domino hall coming down: "DOMINOES!" or "KRA-KA-KRASH!" ("8 PIECES");
- holding 25 m/s: a streak, "LIGHTSPEED!" ("90 KM/H").

All words are generic onomatopoeia written for this game. No franchise catchphrases or signature sounds are used.

`ComicLayer` (DOM over the canvas, pool of 3 cards) draws each event at the projection of its world point. Speed callouts use screen slots. Cards are clamped on screen, pushed off the crosshair, and follow their point with easing.

The six treatments are `soar`, `streak` (static speed lines that stretch in), `slam`, `slice` (a diagonal cut reveal), `pop` and `quake`. Each card has a starburst with an ink outline, a halftone, offset colour plates, a caption tag and four tier sizes. Tier 4 adds a comic-panel frame round the screen for 0.9 s.

Comfort: Reduce Motion fades only and never shows the frame. Motion intensity scales overshoot, rotation and travel (`--cx-k`). Every animation runs once and is eased, so nothing loops, strobes or re-rolls per frame.

## 6. Interface for the VFX side

**Subscribe to comic events.** `WorldRuntime.onComic = (ev: ComicEvent) => …`. Game.ts can forward it to `GameFx` once Task 0 lands. `ComicEvent` contains:

```ts
{ seq, tick, category: 'jump'|'speed'|'smash'|'slash'|'trick'|'cascade'|'land', tier: 1|2|3|4,
  word, sub?, anchor: [x,y,z] | null, dir: [dx,dz], style, hue: 'hot'|'cool'|'acid'|'ink'|'pop',
  score, replaces?, impactFrame: boolean /* tier >= 3 */, hitStopMs: 0 | 40 | 70 }
```

Hooks I have not built, because they belong to VFX:

- **Impact frame:** when `impactFrame` is set, a one-frame or very short ink and halftone treatment in the post pass, using `hue` for the plate colours. Skip it under Reduce Motion.
- **Hit-stop:** `hitStopMs` is a suggested render-side freeze or slow-down length. It must never stop the simulation clock, which is deterministic. Scale it by motion intensity, and use 0 under Reduce Motion.
- **In-world lettering sprites:** if a world-space version of the word is wanted (a sticker that stays where it happened), use `anchor` and `dir` with the existing `Stickers` system. `ComicLayer` is screen space only.
- **Destruction looks:** `BREAK_PROFILES[behaviour]` gives per-behaviour fragments, spread, lift, spin, gravity, bend time and hinge, and directionality. `WorldRuntime.groups()` and `debugWorldGroups()` give a breakable's group and behaviour. BreakableView or `breakFx` can use these for shatter versus topple versus bend-then-break. The cascade's followers arrive as `break` events with `by: 'body'`.

## 7. Requests to other owners

- **Geometry and architecture specialist:** the districts and landmarks are placeholders built from existing decor primitives (box, pillar, shard, orb, ring) through `Dresser`. When `docs/parallel-development/changes/geometry-architecture.md` publishes a generator interface, the district kits (`districts.ts` `Structure.build`) and `LANDMARKS` are the place to call it. Each builder receives a line-local frame, a seeded rng, a side and a lateral distance, and must return all-or-nothing through the keep-out check.
  - Wanted shapes: real arches (curved spans), tapered towers, truss and girder pieces, pipes lying along a heading, rock strata and cliff faces, cloth and banner panels, a window-grid facade, and a gear with teeth.
  - Wanted new breakable models, which need a `BreakableKind` added in `levels/types.ts` (lead) and specs in `breakables.ts`: a barrel (scatter), a bench (split), a lamp post and a sign post (bend-then-break), a wooden fence (scatter), an urn or vase (shatter) and a standing window pane (shatter, not sealed). The archetypes in `props.ts` would switch to them with a one-line change each.
- **Lead:**
  - _(a) chain breaks._ `SimEvents.break` carries `by: 'sword' | 'body'`, so cascade followers look like body smashes. With the Slipstream upgrade (Evolve stride 4 or higher) and a runner above 15 m/s, a follower breaking nearby gives the small slipstream push. An additive `by: 'chain'` would let Evolve ignore cascade breaks. It is not needed for correctness.
  - _(b) cut points._ New props use the default `CUT_POINTS` of 40, so the blade potential in `Rating.bladePotential` grows with the props. If blade grades drop too much, give the prop kinds lower points or leave group followers out of the potential.

## 8. Tests: commands and results

Run in `/home/claude/vs-world` on 2026-11-28:

- `npm run typecheck`: clean. `npm run lint`: clean. `npx prettier --check src tests`: "All matched files use Prettier code style!"
- `npm test`: `Test Files 31 passed | 1 skipped (32)`, `Tests 564 passed | 10 skipped (574)`. The skipped ones are the slot generator, which only runs under `GEN_SLOTS`. The existing `breakables.test.ts` placement rules also pass on the composed courses: props are never inside geometry, ground props stand on a floor, and none sit near hazards or checkpoints. The plain reference line smashes at most 1, and the slashing bot cuts at least 60% of what is present.
- `npm run build`: built.
- `npx playwright test --config /tmp/pw-world.config.ts`: `41 passed (16.7m)`. That is all of `game.spec.ts` and `ui.spec.ts` plus `levels-world.spec.ts`. The config is a copy of the repository config on port 4174, so these runs never touch the integrator's server on 4173.

New tests:

- `tests/unit/levels-world-pool.test.ts` (6): no direct repeats, determinism, weights against flattening, pair penalties, min-gap, filter, fallback, the rhythm.
- `tests/unit/levels-comic.test.ts` (9): jump tiers, fatigue, speed sustain and re-arm, destruction escalation, sword chains, trick chains, cascade and landing words, the global gap and replacement, word memory, determinism, restart.
- `tests/sim/levels-world.test.ts` (13):
  - every course is composed, determinism, the touchable course unchanged;
  - no dressing near the line;
  - stretch variety: at least 3 districts, no direct repeats, none over half the course, varied lengths and densities, limited repeated triples;
  - level identity: district share L1 > 0.35 pairwise, distinct landmark sequences, no landmark repeats;
  - budgets;
  - at least 12 prop groups and at least 1 set piece per course, at least 6 behaviours overall, no 400 m gaps;
  - seeds differ;
  - topple, collapse, shatter and split in the real simulation, and the restart.
- `tests/e2e/levels-world.spec.ts` (3):
  - six courses warped to three checkpoints each and screenshotted, the plans exist and differ, under 400 draw calls;
  - every comic treatment, then real comic moments from the autopilot with the blade, with the governance checked;
  - Reduce Motion (fade only, no panel frame).

What was observed in the screenshots (`docs/world-variety/screens/`):

- Before/after pairs at the same checkpoints show new city canyons and sky bridges (Breakpoint), arcades and towers (Momentum), colonnades and obelisks (Awakening), and a breakable colonnade beside the lane (Ink Falls).
- The comic cards render with outline, burst, halftone and caption. A long tier-4 word first ran off screen and over the HUD; it is now shrunk to fit and kept clear of the HUD column.
- In real play (Breakpoint, autopilot with the blade), the director produced SHNK! (tier 1), SLASH! x3 (tier 2) and CLEAVE! x5 (tier 3).
- No human has played this build. Every check is automated, or was done by me looking at automated screenshots.

## 9. Performance notes

- Decoration is static and merged into the level's one decoration mesh, so it adds vertices but no draw calls. A course gains about 900 to 3,000 decor parts.
- Measured in the browser under SwiftShader, `low` preset, at the same checkpoints on `main` and on this branch: draw calls were about the same (84 to 157 against 81 to 165) and triangles rose 5 to 32%. The counts are noisy, because universe scenery and particles vary; Ink Falls even came out lower.
- Spinning or bobbing pieces each cost a draw call, and `Dresser` caps them at 14 per course.
- Composing a course takes about 60 to 300 ms at load in Node and runs once.
- Props are ordinary breakables, 40 to 90 more per course. BreakableView already culls past 110 m and caps debris at 40 pieces. The simulation's per-tick body check is linear in the number of breakables.
- The comic layer is three DOM nodes, reused. Per frame it does one projection and one transform write per visible card, and the animation is CSS only.
- Under the `low` preset the composed decor is still built in full. A density setting would need a lead-owned settings key; the composer already takes a `density` factor per identity.

## 10. Known limits

- Variety is fixed per course: the same course, seed and slots give the same world. Ghosts, tests and level identity depend on this. Per-run variety still comes from the multiverse.
- Districts restyle with the level's palette (`base`, `alt`, `dark`, `accent`, `glass`), not their own. Per-district lighting or palettes need render-side support (LevelView and WorldMaterial belong to the geometry and environments owners).
- The set pieces are dressing and destructibles, not new course geometry. A collapsing structure under the runner would change the reference line, medals and slots, which needs a level-design pass with `gen:slots`.
