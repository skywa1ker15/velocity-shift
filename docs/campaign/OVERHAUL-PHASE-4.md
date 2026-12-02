# Overhaul Phase 4: level geometry and route variety (2026-12-02)

## Route styles (`src/levels/kit/route.ts`)

Before this phase every winding zone shared one fixed rhythm: a turn before every other checkpoint lane, left and right in turn, at radius 20/26/32. Each chapter now winds its own way, seeded per zone. Later levels in a chapter wind more (×0.9 → ×1.3).

| Chapter | Turns | Radius | S-bends | Climbs and drops |
|---|---|---|---|---|
| 4 Glass Wilds (canyon) | often | 30–42 m sweeping | 30% | big: 3.6–6 m |
| 5 The Still (gallery) | often | 16–20 m tight corners | rare | rare and small |
| 6 First Line (the Tear) | most | 20–36 m mixed | 45% | 3–6 m |

- **No doubling back.** The heading stays within a quarter turn of the run's axis, so a run never crosses over itself.
- **The void stays out of reach.** Climbs and drops never take the run within 9 m of the ground (where the void kills) and lean back down above 30 m.
- **Hand-built Chapters 1 and 3 keep their exact rhythm.** Their set pieces and shard routes are tuned to it. Varying it broke shard-route wall-runs and long jumps, so they stay as they were.

## Chapter decks (Chapters 4–6, `generated.ts`)

- **Weighted by chapter.** Each section type has its own weight in each chapter:
  - **Wilds:** floats, forks, gaps, chutes.
  - **Gallery:** presses, belts, tunnels, collapsing floors.
  - **Tear:** flip tunnels, floats, topples and forks.
- **Two new sections:**
  - **Fork:** the run splits round a gulf. One side is stepping stones to jump; the other a wall-run walkway. Both meet on one landing.
  - **Tunnel:** a roofed corridor with pillars to weave between and glass screens to smash.
- **Difficulty curve:**
  - Hard sections weigh half in a chapter's first level and 1.5× in its last.
  - Fights grow by one enemy a level, from 2 to 5.
  - Heavy enemies (Masons, Forgehands, Bulwarks) join from the third level, at most `level − 2` per fight.

## Fixes found by the simulation suite

- **Checkpoints:**
  - A checkpoint lane follows every two sections, or every one when more than 30 m has passed.
  - There is a checkpoint before each long sweeping turn.
  - A final pass fills any stretch over 55 m and keeps checkpoints in route order.
- **Run-ins and run-offs:**
  - A 10 m run-in before every arena, so a fight's trigger never reaches back over a press.
  - A 12 m run-off after a vent lift, which launches the runner at 17 m/s.
- **Shard ledge:** now a hop up (1 m) and big enough to land on, with the shard at its far end.
- **Boss phases:** platforms widened from 12 to 18 m. Stasis no longer knocks the runner sideways, and lance, chord and fan attacks knock back 1.5 instead of 3.
- **Run pass in Chapters 4–6:** gravity pockets, world flips, power-ups and drifting slabs now keep clear of:
  - the level's own mechanisms (boost pads, collapsing floors, movers);
  - every jump, wall-run or wait on either route;
  - the shard route itself.

  Smash-throughs keep off jump run-ups and landings.

  Chapters 1–3 keep their placements exactly. Changing them broke shard routes that relied on what was placed.
- **Autopilot:** while waiting at a target it now faces it, then walks back to its spot in that frame. Before, it could walk off the platform.
- **Pars:** the Chapter 4–6 par times are measured from the new routes, 237–499 s (`GENERATED_PAR`). Until now this table was empty, so their par goals used 300 s.

## Tests updated for runs of two levels

- **Par:** uses `levelPar`, the sum of both levels' measured pars.
- **Length:** uses both levels' design estimates added together.
- **Registry:** expects five levels a chapter, with a run's zones belonging to its two levels.
- **Shards:** a Chapter 1–3 run keeps both its levels' shard hiding places. Its hint names both.

## Checks

- Lint passes. Unit tests: 41 files, 570 tests, all passing. Production build passes.
- Simulation suite: 974 passed, 75 failed. There are no new failures, and 44 are fixed (119 → 75). Every Chapter 4–6 run's main line now finishes with no deaths.
- Browser: route captures from one level of each chapter show a sweeping canyon turn, a Gallery tunnel, a Tear stair climb and the forks.

## Still open

| Issue | Phase |
|---|---|
| Chapter 1–3 par times (16 tests) | 7 |
| Autopilot deaths in hand-built zones: 1-3, 1-5, 2-2 and 2-5 main lines; six shard routes | 7 |
| Old per-level tests for Chapter 1 (`campaign-ch1a`/`ch1b`, `ch1-polish`) and Sable's chase | 7 |
| The Chapter 4–6 boss zones are sparse (9 solids; they are not yet real arenas) | 6 |
| Comic words stack on top of each other | 7 |
| A collider overlaps another in 1-2 (`c1-04-b`) | 7 |
