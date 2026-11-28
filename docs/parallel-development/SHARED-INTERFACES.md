# Shared interfaces

These are the contracts between systems, as they exist on `main` @ `6abeb26`. A change to anything here is a lead-approved change and must update this file in the same commit.

## Rules for new interfaces

1. **Additive first.** Add a field or event; do not rename or remove one. A removal needs every consumer updated in the same integration and lead approval.
2. **The producer owns the interface.** Movement owns `MoveEvents`, combat owns the break data, Evolve (lead) owns `EvoEvents`, UI owns the store shapes. Consumers request; producers implement.
3. **Simulation-side data must stay deterministic.** Events carry facts (positions, kinds, amounts), never render objects.
4. **One way to do a thing.** Before adding an event, check whether an existing one carries it. Before adding an effect hook, use `Stickers`, `Sparks` or `SlashFx`.
5. Document each new interface here: name, producer, consumers, payload and when it fires.

## Events (`src/core/events.ts` `Emitter<T>`)

### `MoveEvents`: producer movement (`src/movement/types.ts`, emitted by MovementController)

`jump {fromSlide}`, `doubleJump`, `dash {air}`, `dashEnd`, `land {speed, slide}`, `slideStart {boosted}`, `slideEnd`, `wallRunStart {side}`, `wallRunEnd`, `wallJump {side}`, `vault {height}`, `footstep {wall, speed}`, `bump {speed}`, `crushed`, `sprintStart`, `sprintEnd`, `staminaEmpty`, `staminaBack`.
Consumers: CameraRig (through Game), Body / Gait (animation), AudioEngine, effects, Evolution (abilities react to land, slide and dash).

### `SimEvents`: producer lead (`src/gameplay/Simulation.ts`)

`start`, `checkpoint {index, time}`, `death {reason}`, `respawn {index}`, `finish {time}`, `collect {id, index}`, `shortcut {id, hidden}`, `prompt {index}`, `signal {kind, entity}`, `event {name}` (level events: `ev-*` world moves, `open-*` a sealed route opened, `off-*` a mechanism powered down), `sword {action: draw|sheathe|slash, kind, combo, fromSheath}`, `break {index, by: sword|body, hit?: SwordHit}`.
Consumers: Game (effects, audio, HUD, multiverse), Evolution (break and sword), progression (stats).

### `EvoEvents`: producer lead (`src/evolution/Evolution.ts`)

`pickup`, `upgrade`, `synergy`, `flowTier`, `flux`, `surge`, `aegis`, `reflex`, `phased`, `chain`, `shockwave {x,y,z,r,kind}`, `boost {kind}`, `overflow`, `streak {n, milestone?, broken?}`, `effect {id, on}`, `gate`, `power {kind, index, left, extended}`, `pwave {x,y,z,dx,dz}`.

## Data contracts

| Contract                                                         | Where                                          | Producer → consumers                                                                                                           |
| ---------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `InputFrame`                                                     | `src/movement/types.ts`                        | InputManager / Bot / tests → Simulation                                                                                        |
| `MovementConfig` / `player.cfg`                                  | `src/movement/movementConfig.ts`               | movement defines keys; Evolution writes a per-run layer each tick. **A new tuning key must be carried in `Evolution.apply()`** |
| `RunStats`                                                       | `Simulation.ts`                                | Simulation → progression, rating, results                                                                                      |
| `SwordTarget`, `SwordHit`, `bladeDir`, `SLASHES`                 | `src/gameplay/Sword.ts`                        | combat → Simulation, SlashFx (trail follows `bladeDir`), Game                                                                  |
| `BREAKABLE_SPECS`, `BreakableKind`, `BreakableDef`               | `breakables.ts`, `levels/types.ts`             | combat (specs), levels (placement), BreakableView (models)                                                                     |
| `CUT_POINTS`, `COMBO_WINDOW`, `SEALED`                           | `Simulation.ts`                                | combat (with approval) → rating, Evolution                                                                                     |
| `BreakInfo`                                                      | `render/BreakableView.ts`                      | combat → VFX (`breakFx`), audio (`cut(mat, power)`), camera (`rig.onCut`)                                                      |
| `LevelData`, `LevelMeta`, entity defs, `TurnDef`, `EncounterDef` | `src/levels/types.ts`                          | levels → everything                                                                                                            |
| `Course` section API                                             | `src/levels/sections.ts`                       | levels only (`turn`, `sBend`, `breakWall`, `pillarHall`, `splitRoute`, `power`, …)                                             |
| Director tiers (`enc`, `tiers` tags)                             | `levels/types.ts`, `gameplay/Director.ts`      | levels → Simulation (`setPresent`, `setBreakablePresent`)                                                                      |
| `EnvPreset`                                                      | `src/environment/presets.ts`                   | environments → Renderer, LevelView, Sky, effects colours                                                                       |
| `UniverseDef`, `FxLook`, `TrailLook`, `ScreenLook`               | `src/multiverse/universes.ts`, `fx/SlashFx.ts` | environments (universe) → VFX (how effects draw per universe)                                                                  |
| Camera API: `rig.on*`, `shake`, `onCut`, `turnRate`              | `src/camera/CameraRig.ts`                      | movement owns; VFX and combat call it, they do not edit it                                                                     |
| `Stickers.spawn(pos, colour, StickerOpts)`, `Sprite` ids         | `src/fx/Fx.ts`                                 | VFX owns; the sprite sheet is 8×4, with tone markers (shade and core)                                                          |
| `HudState`, `EvoHud`, callouts, toasts, flash                    | `src/app/store.ts`                             | Game.pushHud (lead/UI) → React UI                                                                                              |
| `ResultsData`, `EvolveSummary`, `Rating`                         | `progression/*`                                | UI owns → results screen                                                                                                       |
| `SaveData`, `LevelRecord`, `SAVE_VERSION` (3)                    | `src/save/SaveSystem.ts`                       | UI owns; a version bump needs approval and a migration test                                                                    |
| `Settings`                                                       | `src/settings/settings.ts`                     | lead; new keys need default, sanitizing and a test                                                                             |

## Test hooks (`window.__vs`, the Game instance)

Browser tests use `loadLevel`, `updateSettings`, `debugAdvance`, `debugState`, `debugFrozen`, `debugAuto`, `debugSlash`, `debugStep`, `debugShift`, `debugFx`, `debugFxHold`, `debugFxStep`, `debugSpriteSheet`, `universeIds`, `multiverse`, `sim`, `input`, `evoSeed`, `mvSeed`, `mvManual`, `announce`. Do not rename them. Add new ones with a `debug` prefix.

## Agreed interfaces still to add (requests go here)

| Requested by | What | Producer | Status |
| ------------ | ---- | -------- | ------ |
| (none yet)   |      |          |        |
