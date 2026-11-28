# Architecture for parallel development

This is the map every specialist reads first. It covers how the systems connect, where they meet, and which files are dangerous to touch. The folder-by-folder overview is in `docs/ARCHITECTURE.md`. Movement tuning is in `docs/MOVEMENT.md`, course authoring in `docs/LEVEL_AUTHORING.md`, art rules in `docs/ART_DIRECTION.md` and test commands in `docs/TESTING.md`.

Snapshot: `main` at `6abeb26` (One mode: Evolve). TypeScript, three.js 0.187, Rapier (collision queries only), React 19 + zustand for UI, Vite, Vitest, Playwright. About 36,700 lines in `src/`.

## 1. The two clocks

```
FixedLoop (src/core/loop.ts)
 ├─ tick()  — exactly 120 Hz, deterministic ──────────────────────────────────────┐
 │    InputManager → InputFrame                                                    │
 │    Simulation.tick(input)                    (src/gameplay/Simulation.ts)       │
 │      1 Director.tick       difficulty tiers for encounters coming into sight    │
 │      2 updateEntities      movers, structures, collapse tiles, hazards, fields  │
 │      3 Evolution.preTick   Evolve layer: Surge, effects, power-up clocks        │
 │      4 player.tick         MovementController: one state machine, Rapier KCC    │
 │      5 tickSword           Sword.tick → hits → breakObject → 'break' event      │
 │      6 Evolution.postTick  pickups, Flow, abilities write player.cfg            │
 │      7 stats, tickTurns    run stats; the view yaw owed to course turns         │
 │      8 checkVolumes        checkpoints, triggers, collectibles, shortcuts, finish│
 │    Game: take yaw fixes (gravity, turns) → input.setLook; ghost recorder         │
 └─ frame(alpha, dt) — display rate, interpolated, non-deterministic ──────────────┘
      CameraRig.update → Body (arms/legs/sword) → LevelView / BreakableView / EvoView /
      PowerView → Stickers + Sparks (effects) → SlashFx → multiverse director →
      Renderer.render (world scene, viewmodel scene, one post pass) → pushHud (zustand)
```

**Determinism rule.** Nothing on the tick side may read wall-clock time, `Math.random`, frame rate or render state. Tests, bot reference runs, medal times and ghosts depend on it. Visual code may use the frame clock freely, but it must never feed back into the simulation.

## 2. How the systems talk

Systems communicate through typed event emitters (`src/core/events.ts`). Almost all cross-system wiring is in one place: `src/app/Game.ts` subscribes to the events and calls the views, effects, audio, camera and HUD.

| Producer                | Events / API                                                                         | Main consumers (all in Game.ts)                        |
| ----------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| `MovementController`    | `MoveEvents`: jump, land, slideStart, dash, wallRunStart, sprintStart, staminaEmpty… | CameraRig (`rig.on*`), Body, audio, dust/spark effects |
| `Simulation`            | `SimEvents`: checkpoint, death, respawn, collect, sword, break, event, finish…       | effects, audio, HUD callouts, multiverse, progression  |
| `Evolution`             | `EvoEvents`: pickup, upgrade, power, pwave, shockwave, effect, streak…               | effects, audio, HUD                                    |
| `BreakableView.break()` | returns `BreakInfo` (kind, material, centre, cut plane, power)                       | `Game.breakFx` (particles), audio, camera              |
| `Game.pushHud`          | writes `HudState` / `EvoHud` into the zustand store                                  | React HUD (`src/ui/Hud.tsx`)                           |
| `finishRun`             | `ResultsData`                                                                        | Results screen                                         |

Contracts are listed in `SHARED-INTERFACES.md`.

## 3. Dependency hotspots (measured from imports)

| File                         | Fan-in          | Why it matters                                                            |
| ---------------------------- | --------------- | ------------------------------------------------------------------------- |
| `src/levels/types.ts`        | 31              | every level, entity, breakable and turn type: a change ripples everywhere |
| `src/core/math.ts`           | 24              | shared maths                                                              |
| `src/levels/LevelBuilder.ts` | 13              | all course data                                                           |
| `src/movement/types.ts`      | 13              | InputFrame, MoveEvents, the collision interface                           |
| `src/gameplay/Simulation.ts` | 10 (fan-out 14) | the run: everyone's logic meets here                                      |
| `src/app/Game.ts`            | fan-out 40      | the hub: wiring, effects, HUD pushes, menus, debug hooks                  |
| `src/evolution/Evolution.ts` | fan-out 11      | writes movement tuning, sword reach, cuts objects, runs power-ups         |

## 4. Critical dependencies (what breaks what)

1. **Movement changes move every reference.** The test bot runs every course in the base simulation (no Evolve layer). Its times set the medal times (`src/levels/registry.ts`), its paths generate the Evolve slot files (`src/evolution/slots/*.json`), and `levels.test.ts` requires a gold medal on the reference run. Changing speed, jump height or friction changes all of that. Regenerate it; never hand-merge it.
2. **Course geometry changes do the same**, for the course they touch. Bump the course's `layout` in the registry when a rebuilt course invalidates old bests.
3. **Evolve rewrites movement through a layer.** `Evolution.apply()` builds `player.cfg` each tick from `movementConfig` plus upgrades and power-ups. New tuning keys in `movementConfig` must be carried through it, or Evolve silently drops them.
4. **Destruction is split across four files.** The logic is in `Simulation.breakObject` (stats, points, events). The shapes are in `gameplay/breakables.ts`. The models and debris are in `render/BreakableView.ts`. The particles are in `Game.breakFx`. New breakable kinds touch all four.
5. **Courses turn.** `src/levels/bend.ts` maps sections onto a bent path. Nothing may assume "forward is +Z". Use distances, the reference line or the Director's `reached` order.
6. **The look is per universe.** Effects, trails and the character all switch style with the universe (`multiverse/universes.ts` `FxLook`, `TrailLook`, shader style index). A new effect must look right in all ten, especially Ink (black/paper), Neon (glow, no ink) and the pixel universes.
7. **Saves are versioned** (`SAVE_VERSION`, now 3). A change to the save shape needs a migration and a test, and only one branch may bump the version per integration round.
8. **Tests drive the real game through `window.__vs`** (debug hooks on `Game`). Renaming a hook breaks browser tests.

## 5. Shared files and how they are protected

| File                                                                     | Rule                                                                                                                                                                   |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/Game.ts`                                                        | **Shared by regions** (methods listed in `ownership.json` → `gameRegions`). Edit only your region. The lead integrates any change to loading, the loop or debug hooks. |
| `src/gameplay/Simulation.ts`                                             | Lead-owned. Combat may change `tickSword` / `breakObject` / `CUT_POINTS` with lead approval. Levels may change `checkVolumes` / `tickTurns` the same way.              |
| `src/evolution/*`                                                        | Lead-owned (Evolve is the game's only mode and touches movement, combat and HUD).                                                                                      |
| `src/levels/types.ts`, `src/movement/types.ts`, `src/core/*`             | Lead-owned: changes must be additive and agreed.                                                                                                                       |
| `src/settings/settings.ts`                                               | Lead-owned: a new setting needs a default, sanitizing and a test.                                                                                                      |
| `src/render/Renderer.ts`, `quality.ts`, `src/physics/*`                  | Lead-owned: the pipeline and the physics integration.                                                                                                                  |
| `tests/e2e/game.spec.ts`, `tests/e2e/ui.spec.ts`, `tests/sim/harness.ts` | Lead-owned: specialists add new test files instead.                                                                                                                    |
| `CHANGELOG.md`, `README.md`, configs                                     | Lead-owned: specialists write their branch report instead.                                                                                                             |
| `src/evolution/slots/*.json`                                             | Generated: `npm run gen:slots` after a merge.                                                                                                                          |

## 6. Known architectural debt (worth fixing early)

- **Game.ts mixes every concern.** The cleanest fix is to extract the effect helpers and effect calls into `src/fx/` behind a small `GameFx` class that receives the same events. Game.ts would then only route events. This is proposed as the VFX specialist's first, behaviour-preserving task (see INTEGRATION-GUIDE.md, "Task 0"). Until it is done, region ownership is the guard.
- **The test bot cannot play Evolve builds.** It plays the base simulation. Upgraded runs are covered only by unit tests and targeted browser tests.
- **Audio is one 750-line synthesiser** that every system triggers. It is lead-owned; new sounds are requested.
