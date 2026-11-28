# Branch ownership

The machine-readable version of this file is `ownership.json`, and `node scripts/check-ownership.mjs <branch>` checks a branch against it. When the two disagree, `ownership.json` wins; fix this file.

## Branches

| Branch                        | Specialist                         | Owns (short)                                         | Base                         |
| ----------------------------- | ---------------------------------- | ---------------------------------------------------- | ---------------------------- |
| `main`                        | Lead developer (Agent 1)           | stable game, integration, shared core                | —                            |
| `feature/player-movement`     | Agent 4: Player Movement & Physics | controller, stamina, camera rig, input               | `chore/parallel-development` |
| `feature/vfx-animation`       | Agent 2: VFX & Animation           | effects, slash trails, character animation           | same                         |
| `feature/level-design`        | Agent 3: Level Design & Generation | sections, courses, entities, Director, slots         | same                         |
| `feature/combat-destruction`  | Agent 5: Combat & Destruction      | sword, breakables, debris, cut logic (with approval) | same                         |
| `feature/environments-worlds` | Agent 6: Environments & Worlds     | universes, skies, world material, scenery, palettes  | same                         |
| `feature/ui-progression`      | Agent 7: UI & Progression          | menus, HUD, results, progression, save               | same                         |
| (read-only)                   | Agent 8: QA                        | reviews all branches, writes reports                 | —                            |
| `chore/parallel-development`  | Lead                               | this documentation and the ownership checker         | `main` @ `6abeb26`           |

`development/phase-2` is an old mirror of `main` and is now retired. Do not work on it.

## Files by owner

**Player movement** (`movement`)

- `src/movement/MovementController.ts`, `movementConfig.ts` (not `types.ts`)
- `src/camera/CameraRig.ts`
- `src/input/InputManager.ts`, `bindings.ts`
- `src/gameplay/Gravity.ts`
- `docs/MOVEMENT.md`
- tests: `tests/sim/movement`, `chains`, `stamina`, `gravity`; `tests/unit/air`, `moves`, `slide`; new `tests/*/movement-*`

**VFX & animation** (`vfx`)

- `src/fx/*` (Stickers sprite system, Sparks, motes, `SlashFx`)
- `src/character/*` (Body, ArmRig, Gait, Runner, SwordModel)
- `src/multiverse/character.ts` (how each universe draws the runner, arms and sword)
- `src/render/PowerView.ts`, `EvoView.ts`, `ink.ts`
- Game.ts region: `breakFx`, `puffs`, `glints`, `burst`, `flames`, `shock`, `slashFlames`, `eyeDist`, `wallPoint`, `count`, `evoVisuals`, `updateBrace`, `breakApart`, `gravityFeedback`, plus the effect-spawning lines inside event handlers
- tests: `tests/unit/body-anim`, `character`, `gait`, `fx-sprites`; new `tests/*/vfx-*`

**Level design** (`levels`)

- `src/levels/*` except `types.ts` (sections, bend, LevelBuilder, profile, tubes, registry, `data/*`)
- `src/entities/Entities.ts`
- `src/gameplay/Director.ts`, `slashables.ts`
- `src/evolution/slots/*.json`, only through `npm run gen:slots`
- `docs/LEVEL_AUTHORING.md`
- tests: `tests/sim/levels`, `hazards`, `hidden-routes`, `phase3`, `phase5`, `gen-slots`; new `tests/*/levels-*`

**Combat & destruction** (`combat`)

- `src/gameplay/Sword.ts`, `breakables.ts`
- `src/render/BreakableView.ts` (object models, cut splitting, debris motion), `convex.ts`
- with lead approval: the `tickSword`, `breakObject`, `CUT_POINTS`, `COMBO_WINDOW` and `SEALED` parts of `Simulation.ts`
- tests: `tests/sim/sword`, `breakables`; `tests/unit/convex`; new `tests/*/combat-*`

**Environments & worlds** (`environments`)

- `src/environment/presets.ts`
- `src/multiverse/*` except `character.ts` (universes, sky styles, surface styles, Scenery, visual Director, plan, uniforms)
- `src/render/Sky.ts`, `WorldMaterial.ts`, `LevelView.ts`, `UniversePost.ts`, `geometry.ts`
- Game.ts region: `buildScenery`, `applyFxLook`, `setMotes`, `setEnv`, `beginMultiverse`, the menu scene (`showMenuScene`, `frameMenu`, `menuMultiverse`, `menuBlocked`, `keepMenuCamClear`)
- tests: `tests/unit/multiverse`; new `tests/*/environments-*`

**UI & progression** (`ui`)

- `src/ui/*` (all screens and CSS), `src/app/store.ts`
- `src/progression/Progression.ts`, `Rating.ts`
- `src/save/SaveSystem.ts` (a version bump needs lead approval)
- Game.ts region: `pushHud`, `evoHud`, `effectRows`, `flowMove`, `staminaFrac`, `maybeSwordHint`, `showResults`, `announce`, plus the `store().call` and `ui.getState()` lines in handlers
- tests: `tests/unit/progression`, `save`; `tests/sim/progression`, `rating`; new `tests/*/ui-*`

**Lead** (approval required for anyone else)

- `src/app/Game.ts` outside the regions above, `src/app/main.tsx`
- `src/core/*`, `src/physics/*`, `src/render/Renderer.ts`, `quality.ts`
- `src/gameplay/Simulation.ts`, `Bot.ts`
- `src/evolution/*` (Evolve: abilities, collectibles, power-ups, slots logic)
- `src/levels/types.ts`, `src/movement/types.ts`, `src/settings/*`, `src/audio/*`, `src/replay/*`, `src/dev/*`
- test infrastructure (`tests/sim/harness`, `botdebug`, `course`, `measure`), `tests/e2e/game.spec.ts`, `tests/e2e/ui.spec.ts`, `tests/unit/core`, `no-flicker`, `tests/sim/evolution`, `overhaul`
- `CHANGELOG.md`, `README.md`, `docs/*` (except your own doc and your report), `package.json`, configs, `.github/`, `vercel.json`

## Rules

1. **Edit your own files.** If you need a change in someone else's file, write a request in your branch report (what, why and the exact interface). The lead decides, and the owner makes the change or approves yours.
2. **Lead-approval files** may be changed only after an approval recorded in your report under "Approved shared changes". Keep such changes small and additive.
3. **Game.ts:** edit only your region. A new method of yours goes inside your region. A new event subscription goes inside the existing handler, next to the other systems' lines; do not reorder them.
4. **New tests go in new files** named for your area (`tests/sim/combat-....test.ts`, `tests/e2e/levels-....spec.ts`). Change a shared test only when your intended behaviour change breaks it, and list it in your report.
5. **Generated data is never merged by hand.** That means `src/evolution/slots/*.json`, medal times and layout versions. Movement and level-design branches may regenerate them on their own branch so that their tests pass, but the lead regenerates them again on `main` after each merge.
6. **No new runtime dependencies** without lead approval.
7. **Evolve is the only mode.** Never reintroduce Pure, a mode switch or a mode setting.
8. **Do not push to `main`**, merge into `main`, or change Vercel or production settings. Push only your own branch.
