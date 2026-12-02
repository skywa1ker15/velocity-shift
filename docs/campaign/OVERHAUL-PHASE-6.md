# Overhaul Phase 6: boss arenas (2026-12-02)

## Each late boss has its own stage (`bossArena` in `generated.ts`)

Before this phase the Chapter 4–6 boss zones were the route with a pit beside it: Regent Anvil's forge, recoloured. Each boss now has a stage built for it. All of it stands beyond the pit or high overhead, so nothing comes between the runner and the boss.

| Boss | Stage |
|---|---|
| The Chorus | **A crystal hollow.** Spires of crystal rise from the far side of the pit, shards turn and bob over it, and rings of light circle its deck. The singing, made visible. |
| Warden-Prime | **A gallery.** A white wall behind its deck is hung with framed canvases, with colonnades at either end. The great empty final frame it guards stands at the end of its deck. |
| The Curator | **The Tear.** Pieces of the five worlds drift round the pit, empty frames turn in the air, and two halos of rifts hang over its deck. |

## The runner's side of the stage

- **Target platforms** are 18 m wide.
  - An **edge rail** runs along the outer side, so a blow from across the pit never throws the runner off the far edge. A low kerb lines the pit side.
  - **Cover:** two low walls on the pit side of each platform. A boss's lanes and waves stop at the first wall in their way, so a runner can shelter behind one through a combo. This is environmental interaction the fight can use.
  - Platforms are joined by **lit catwalks** instead of gaps. The fight is the boss: jumping at speed under fire overshot the gaps' landings.
- **Target frames are open frames** (two slim posts and a lit lintel) instead of solid blocks, everywhere a phase boss has targets: Regent Anvil's forge and the three late stages. The runner cutting a chain looks through the frame at the boss.

## Two fixes that apply across the whole game

- **Flat rings were drawn as giant domes.** Many levels write a ring decor as [radius, radius, thickness]; the renderer read the second value as the tube's radius. Every such ring became a fat torus:
  - Regent Anvil's forge ring was an 18 m-thick dome that hid the boss on every forge stage, Chapter 3 included.
  - The rings over gravity pockets, the 4-x float gaps, and rings in 1-4, 2-2, 2-4, 2-9 and 3-5 were affected too.

  The renderer and the world's clearance checks now read both forms (`ringTube`).
- **Near background props stay off boss stages.** Where the Tidemother or a phase boss fights across a gap, only the far skyline props stand round the stage.

## Checks

- Lint passes. Unit tests: 42 files, 573 tests, all passing. Production build passes.
- Simulation suite after the rail, cover and ring changes: 999 pass and 50 fail (75 at the end of Phase 4).
  - One new failure: the 5-5 main line, caused by the gaps between Prime's targets. The catwalks fix it.
  - All six boss levels' main lines were then re-run: only the old 1-5 and 2-5 route deaths remain (in their non-boss zones).
  - `bosses-phase`: 5/5. Every phase of the Anvil, Chorus, Prime and Curator is won with no deaths. The phase-length floor is now 15 s, at least one combo and its opening (it was 20 s).
- Browser captures of all five stage bosses (Chorus, Prime, Curator, Anvil, Tidemother) at intro, wind-up and opening. The dome is gone, and the boss reads across its pit.

## Still open (Phase 7)

| Issue |
|---|
| Chapter 1–3 par times |
| Autopilot deaths in hand-built zones (1-3, 1-5, 2-2, 2-5) and some shard routes |
| Old per-level Chapter 1 tests |
| Comic words stack on top of each other |
| A collider overlaps another in 1-2 |
| Respawn edge case: after a death in a boss phase the autopilot can fall on its way back |
