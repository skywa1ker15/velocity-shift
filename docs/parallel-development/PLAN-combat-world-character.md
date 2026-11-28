# Shared plan: character & sword, world & destruction, combat VFX

Status: built and integrated (see CHANGELOG, "Blade, body and breakage"). Base: `main` @ `e919cc6`.

## 1. How the systems talk today

```
InputManager ─► Simulation.tick (120 Hz, deterministic)
                 ├─ MovementController ── MoveEvents (jump, dash, land, wallJump, slide…)
                 ├─ Sword ─────────────── SimEvents.sword {draw|sheathe|slash, kind, combo, fromSheath}
                 ├─ breakables ────────── SimEvents.break {index, by: sword|body, hit}
                 ├─ Evolution ─────────── EvoEvents.power / shockwave / surge / upgrade…
                 └─ entities ──────────── SimEvents.signal {collapse, fall, structure…}
WorldRuntime (levels/world) ─ cascades (group breaks) ─ ComicDirector ─► onComic
                                   │
                         src/app/Game.ts  (2 700 lines: every event is wired to every view here)
                                   │
   Body/ArmRig/SwordModel · Runner (ghost, menu) · SlashFx · Stickers/Sparks (fx/Fx.ts)
   BreakableView (per-kind break meshes) · LevelView · PowerView · CameraRig · UniversePost · ComicLayer · Audio
```

Facts that shape the work:

- **`Game.ts` is the only hub.** Character, world and VFX work all end in edits to the same event handlers. That is the main collision risk, and why step 0 exists.
- **First person.** The player sees skinned arms, hands, the sword, and legs/lower torso (`Body`, `ArmRig`). The full figure (`Runner`) is only the best-run ghost and the menu runner. Animation is procedural (pose targets, springs, IK); there are no clips.
- **Sword.** One attack input; five slash kinds (horizontal, vertical, diagonal, running, aerial), a ground combo, a quick-draw. No light/heavy/charged attacks.
- **Sword power-ups** (timed, Evolve): Energy Blade, Forward Wave, Blade Burst. Today they only tint the slash trail.
- **No enemies, no player health.** "Sentinel" and "target" are static breakables. Death is a fall or hazard with a 0.25 s respawn.
- **Destruction.** 20+ breakable kinds with per-kind break meshes; walls already open a real path (collider removed). Prop groups cascade (collapse, topple, shatter, scatter, swing, split, burst), but `BREAK_PROFILES` (how pieces should move per behaviour) is not yet used by the render side.

## 2. Step 0 (integrator, before anything else): the presentation contract

New file `src/core/presentation.ts`, owned by the integrator, additive changes only. `Game.ts` translates simulation events into these once; views subscribe. After step 0 the three areas no longer need to edit `Game.ts` handlers.

```ts
export type SwordForm = 'base' | 'inferno' | 'void' | 'lightning' | 'frost' | 'celestial';
/** 1 light · 2 heavy (combo finisher, quick-draw, aerial drop) · 3 special (power-up slash, wave, burst). */
export type Strength = 1 | 2 | 3;

export interface PresentationEvents {
  /** Sword attack: the cutting window opened. */
  slash: {
    serial: number;
    kind: Slash;
    strength: Strength;
    combo: number;
    fromSheath: boolean;
    form: SwordForm;
    pose: AttackPose;
    reach: number;
  };
  /** Sword transformation: a power-up started, changed or ran out, or a form was equipped. */
  swordForm: { from: SwordForm; to: SwordForm; cause: PowerKind | 'equip' | 'expire'; seconds: number };
  /** A blade or body hit on something (fires with `destroy` when the hit breaks it). */
  hit: {
    target: BreakableKind;
    role: 'prop' | 'guardian' | 'structure';
    mat: BreakMat;
    at: V3;
    normal: V3;
    along: V3;
    power: number;
    strength: Strength;
    form: SwordForm;
    by: 'sword' | 'body' | 'chain';
    bullseye: boolean;
  };
  /** Environment destruction: one object broke. */
  destroy: {
    index: number;
    kind: BreakableKind;
    mat: BreakMat;
    behaviour: Behaviour | null;
    group: number;
    at: V3;
    size: V3;
    by: 'sword' | 'body' | 'chain';
    power: number;
    form: SwordForm;
    opensPath: boolean;
  };
  /** Large structure coming down (entities: collapse, fall, structure). */
  collapse: { at: V3; size: V3; dist: number };
  power: { kind: PowerKind; left: number; extended: boolean; at: V3 };
  comic: ComicEvent;
  move: { kind: keyof MoveEvents; speed: number; side: 1 | -1 | 0; impact: number };
}

/** Camera effects: owned by VFX. Nobody else touches CameraRig / UniversePost / the loop's time scale. */
export interface CameraFx {
  kick(kind: 'dutch' | 'nod' | 'fov' | 'lurch', amount: number): void;
  shake(amount: number): void;
  /** Hit-stop seconds and impact-frame strength; rate-limited and comfort-gated inside. */
  beat(o: { stop?: number; frame?: number }): void;
}

/** Read-only character state for effects (trail anchors, form). Owned by character. */
export interface CharacterView {
  readonly swordForm: SwordForm;
  /** 0..1 through the current transformation animation (1 = settled). */
  readonly transformT: number;
  /** Blade base and tip in world space this frame (for trails, flames along the blade). */
  bladeLine(base: THREE.Vector3, tip: THREE.Vector3): boolean;
}

/** Read-only destructible state. Owned by world. */
export interface DestructibleView {
  state(index: number): 'intact' | 'cracked' | 'broken';
  group(index: number): number;
  profile(index: number): BreakProfile | null;
}
```

**Status: step 0 is built** (branch `integrate/combat-pass`). The authoritative types are in `src/core/presentation.ts` (they extend the sketch above with `PresentationCtx` and `PresentationModule`).

Each layer has one entry point that `Game.ts` already calls, so no layer needs to edit `Game.ts`:

| Layer       | Entry point                                                        | Receives                                                  |
| ----------- | ------------------------------------------------------------------ | --------------------------------------------------------- |
| A character | `src/character/CharacterPresentation.ts` → `attachCharacter(ctx)`  | bus, scenes, camera; sets `ctx.character`                 |
| B world     | `src/render/DestructionPresentation.ts` → `attachDestruction(ctx)` | bus, scenes; sets `ctx.destructibles`                     |
| C effects   | `src/fx/CombatFx.ts` → `attachCombatFx(ctx)`                       | bus, `ctx.cameraFx`, `ctx.character`, `ctx.destructibles` |

Each returns `{ level?, clear?, frame?, dispose? }`. Sword form: `POWER_FORM` maps Blade Burst → inferno, Forward Wave → void, Energy Blade → lightning; `Game.equippedForm` is the form worn otherwise. Test hooks: `__vs.debugPresentation()`, `__vs.debugForm(form)`; `tests/e2e/presentation.spec.ts` covers the bus.

Existing effects stay where they are (`Game.ts` effect helpers: `breakFx`, `burst`, `flames`, `shock`, `slashFlames`, `heavyMoment`, `speedStreaks`). Only the effects layer (C) may change or move those; A and B never edit `Game.ts`.

## 3. Ownership

| Area                       | Owns                                                                                                                                                    | Must not edit                           |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| **A. Character & sword**   | `src/character/*`, `src/replay/Ghost.ts` (visuals), new `src/character/SwordForms.ts`, cosmetic previews in `src/ui/previews.ts`                        | fx, comic, render, levels               |
| **B. World & destruction** | `src/levels/*`, `src/geometry/*`, `src/gameplay/breakables.ts`, `src/gameplay/slashables.ts`, `src/render/LevelView.ts`, `src/render/BreakableView.ts`  | fx, comic, camera, character            |
| **C. VFX & comic**         | `src/fx/*`, `src/comic/*`, `src/camera/CameraRig.ts`, `src/render/UniversePost.ts`, `src/core/loop.ts`, HUD comic CSS                                   | character, levels, BreakableView meshes |
| **Integrator**             | `src/app/Game.ts`, `src/core/presentation.ts`, `Simulation.ts`, `Sword.ts`, `Evolution.ts`, `levels/types.ts`, `settings.ts`, `quality.ts`, audio, save | –                                       |

Who provides what to whom:

- **A → C:** `CharacterView` (form, transform progress, blade line). C draws flames, arcs, frost and trails along A's blade; A draws no particles.
- **B → C:** `destroy` / `collapse` events with material, behaviour and size; `DestructibleView`. B moves the fragments (meshes); C adds dust, sparks, shockwaves, lettering. No duplicate debris.
- **C → A, B:** `CameraFx`. A and B never shake the camera or stop time themselves.
- **Shared look:** one palette per sword form (`SwordForms.ts`, owned by A) used by the blade (A), slash and impact effects (C) and power-up pickups (integrator), so a form reads as one thing.

## 4. What each area builds

**A. Character & sword**

- Sword redesign (blade profile, fuller, guard, wrap, pommel, engraving), still inked and cel-shaded.
- Five forms that change geometry, not only colour: Inferno, Void, Lightning, Frost, Celestial; a transformation animation (blade segments part, guard opens, reforms).
- Arms and gloves: layered gauntlet, bracer, straps; legs and lower torso to match; `Runner` full-figure redesign (ghost and menu).
- Animation: anticipation, follow-through and recovery on every slash kind, with shoulders/torso contributing; idle, sprint, fall and landing polish; draw and sheathe.

**B. World & destruction**

- New breakable kinds: barrel (incl. explosive), bench, lamp, fence, urn, window pane, door, hanging sign/chain.
- Per-behaviour fragment motion using `BREAK_PROFILES`; cracked state on multi-hit objects; fragment budget and pooling.
- Weak walls with visible tells (cracks, different masonry) that open side rooms with collectibles, placed off the racing line.
- Objects that fall when their support is cut; explosive barrels that break their neighbours (through the existing cascade).
- Environment detail in districts: rubble, pipes, cables, supports, vegetation, built with the geometry kit.

**C. VFX & comic**

- Slash profiles per kind (wide sweep, narrow descending cut, diagonal, running, aerial ring) and per strength.
- A full effect package per sword form (trail, blade aura, hit burst, pickup).
- Slash lettering: word, size and treatment chosen by strength and form, laid along the cut, never over the crosshair; shares the comic system's cooldowns so words don't stack.
- Impact effects per target role and material; destruction dust, shockwaves and settling dust per material.
- Camera: heavy hits clearly stronger than light ones, all through `CameraFx`.

## 5. Decisions (settled with the project owner)

1. **Models first.** The owner's main concern is the geometry of the player and of other entities: more detail, better-looking models. That is the priority in A (player, sword, guardian figures) and B (props, structures, entities).
2. **Enemies.** Allowed, not the priority. This pass: sentinels and targets become detailed "guardian" figures with hit reactions and their own impact effects. Moving enemies with AI and player health are a later, separate change (they alter how courses play and their medal times). A builds the guardian figure (`src/character/figures.ts`); the integrator fits it into `BreakableView`; B leaves the sentinel and target meshes alone.
3. **Attack types.** One attack input stays; strength is derived (Vertical finisher, quick-draw and aerial are heavy; any swing during a sword power-up is special). No charged attack in this pass.
4. **Sword forms.** Blade Burst → Inferno, Forward Wave → Void, Energy Blade → Lightning (durations and effects unchanged); Frost and Celestial are forms for the plain sword, unlocked through progression (wired by the integrator).
5. Player hit reactions, dodges and death animations apply only to states the game has (respawn, landing, bump).

## 6. Rules carried over

Deterministic simulation (no `Math.random`); Evolve is the only mode; no flicker; comfort settings respected; the racing line, checkpoints and medal times stay valid (`gen:slots` only if a layout changes); nothing is pushed until typecheck, lint, unit tests, build and browser tests pass on the integrated result; no claims of human playtesting.

## 7. Order and integration

1. Step 0: contract + `Game.ts` translation layer, existing behaviour unchanged, tests green.
2. A, B, C against the contract (C last or against stubs, since it consumes A and B).
3. Integration: one palette check per form across blade, trail, hit and pickup; performance before/after; full tests; gameplay captures of every slash kind, every form, every new breakable and a weak-wall room; then merge, deploy, verify.
