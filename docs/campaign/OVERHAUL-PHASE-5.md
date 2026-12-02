# Overhaul Phase 5: chapter environments and visual identity (2026-12-02)

## Chapters 4–6 get worlds of their own (`src/environment/presets-late.ts`)

Until now the generated chapters borrowed the Trials' skies zone by zone (faceted, verticality, inkfalls, breakpoint, awakening, training, shiftpoint, core, momentum, blockfall). They looked like each other and like the Trials. Each chapter now has a family of five looks, four for its runs and one for its boss's arena. They vary in light and weather, never in kind.

| Chapter | The look | Zones | Boss arena |
|---|---|---|---|
| 4 Glass Wilds | sandstone floors, teal and cyan crystal, violet sky, pollen motes | wilds, wildsCanyon, wildsBloom, wildsStorm | wildsChorus: night, aurora, the crystal glowing |
| 5 The Still | bone-white gallery, charcoal ink, one crimson accent, flat even light, desaturated | still, stillHall, stillVault, stillNegative (black walls, white ink) | stillFrame: a red dusk behind the final frame |
| 6 First Line | indigo void, stars and aurora, magenta and cyan rifts, falling motes | tear, tearDrift, tearSeam, tearCold | tearCurator: crimson, the Curator's gallery of worlds |

Chapters 1–3 already had their own families (halcyon*, maren*, ember*), and every zone already uses one.

## The multiverse respects the chapter

- **Each chapter shifts only among its own universes** (`CHAPTER_SHIFTS`). Before, every run's home was the same, and shifts drew from all ten universes, which erased the chapter.
  - Halcyon: comic and neon.
  - Maren: watercolour and ink.
  - Emberlock: comic, voxel and the Bloom.
  - The Wilds: facets, the Bloom and watercolour.
  - The Still: ink, watercolour and facets.
  - The Tear, where the worlds collide: all ten.

  Home is always the chapter's own look.
- **No shifts in a boss's stage.** A zone holding the Gatekeeper, Sable, the Tidemother or a phase boss keeps one look from start to finish. Before, the art style could change mid-fight.

## Applied across the whole game

| Change | Where |
|---|---|
| Hit flash and wear when a boss loses a target | Every boss. Phase 2 gave it to the Anvil, Chorus, Prime and Curator; Phase 5 adds the Tidemother (flash, dim, flicker) and the Gatekeeper (stone flashes white when a seal is cut). Sable's duel has its own hit reactions. |
| No leash for a boss on its own stage (Phase 3) | Every passive stage boss: the Tidemother and the four phase bosses |
| Bosses within 40 m of their trigger (Phase 2) | All 17 boss spawns (unit test) |
| Run pass kept out of boss zones (Phase 2) | All chapters |
| Floor telegraphs, combos, openings and guarded targets (Phase 3) | The four phase bosses. The Gatekeeper, Sable and the Tidemother keep their own designed mechanics and telegraphs (sector marks, the duel, the beam line). |
| Chapter route styles (Phase 4) | Chapters 4–6 vary. Chapters 1 and 3 keep their tuned rhythm. Chapter 2's water is laid out by hand. |
| Run-pass guards near mechanisms and routes (Phase 4) | Chapters 4–6. Chapters 1–3 keep their placements: changing them broke shard routes. |
| Chapter looks and shift families (Phase 5) | All six chapters (unit test over all 30 runs) |

**Fixed:** the generated registry overwrote the measured Chapter 4–6 pars with a 75 s-a-zone estimate whenever it loaded. It now only estimates a run that has no measured par.

## Checks

- Lint passes. Unit tests: 42 files, 573 tests, all passing, including the new `chapter-identity` test. Production build passes.
- Chapter 4–6 level simulations: 176 pass and 4 fail, the same 4 as at the end of Phase 4 (the boss zones' solid count; the 4-4 shard route). The Chapter 4–6 par tests now pass.
- Browser captures: the Wilds, the Still (gallery and negative room), the Tear, and the Chorus's and the Curator's stages.
