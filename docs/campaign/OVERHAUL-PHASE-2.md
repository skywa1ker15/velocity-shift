# Overhaul Phase 2: boss models and animation (2026-12-02)

## What changed

- **Three new bosses** (`src/character/bosses/phaseBossViews.ts`). Until now these were Regent Anvil repainted.
  - **The Chorus** (Ch. 4) has no body. It is a crystal heart hung in three tilted, spinning rings of shards, under a crown of spires.
    - Wind-up: it draws the rings in tight. Attack: it throws them wide.
    - Damage: shards fall dark out of the rings, outer ring first, and lie where they land.
    - Defeat: every shard drops and the crown topples.
  - **Warden-Prime** (Ch. 5) is a tall, slim lancer on jointed legs. It has a narrow helm with a vertical lit slit, shoulder fins, a cape of plates and a lance of light.
    - Wind-up: it draws the lance back. Attack: it drives the lance forward.
    - Damage: it loses cape plates and leans further.
    - Defeat: it kneels.
  - **The Curator** (Ch. 6) is a floating robed figure with a lens for a head, thin long-fingered arms and eight orbiting picture frames.
    - Wind-up: the frames tighten and turn toward the runner, and the lens flares.
    - Damage: frames break and fall at its feet.
    - Defeat: it sinks into its robe and the lens dims.
- **Shared boss states** (`BossFigure`) for all three:
  - It rises at the intro.
  - It flinches, with a white hit flash, when a phase target falls.
  - Its glow dims and flickers as it is worn down.
  - It collapses at the end.
  - The Anvil gets the same flinch, flash and wear.
- **Bosses are in view at their intro.**
  - The Anvil, Chorus, Prime and Curator spawn level with the fight trigger, across the pit, about 27 m away. Before, they spawned mid-zone, 74–104 m off.
  - The Tidemother's first phase now spawns about 33 m from its trigger.
  - Her second phase now triggers at the wreckage arena, not 169 m back at the zone's start.
  - New test: `tests/unit/boss-in-view.test.ts` checks that every one of the 17 boss spawns is within 40 m of its trigger, on the zones as the game builds them.
- **The run pass keeps out of boss zones.** No extra buildings, drifting slabs, world flips, gravity pockets or power-ups appear there.

## Checks

- Lint passes. 41 unit files, 570 tests, all pass. Production build passes.
- Simulations of the boss levels show no regressions against the Phase 1 baseline.
  - The Gatekeeper suite passes.
  - The 3-5 main line passes.
  - The remaining failures are the ones recorded in Phase 1.
- Browser captures: each phase boss at its intro, mid-fight and wind-up, at 1280×720 on high settings. The Chorus, Prime and Curator all read as distinct silhouettes at about 28 m.

## Found for Phase 3

- **Bosses never stride.** The attack cooldown (2.4–2.6 s) is shorter than an attack (wind-up, strike, recovery: 2.9 s). So the boss is always busy and never moves to keep level with the runner.
- **Boss instructions are generic.** Every phase boss says "Jump his shockwaves and stomps".
- **Every phase boss still has the Anvil's moveset.**
- **Some zones run past the boss.** In Chapters 4–6 the route continues about 130 m beyond the boss's deck, so the boss falls out of view (Phase 6 arenas).
