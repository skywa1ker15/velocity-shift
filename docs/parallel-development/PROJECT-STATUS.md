# Project status

The lead maintains this file. It was last updated at setup of the parallel workflow, 2026-11-28.

## Stable build

- `main` = `6abeb26` "One mode: remove Pure, Evolve is the only way to play". It is deployed to production at https://velocity-shift.vercel.app (deployment `dpl_gndnz1djyJyyu9fkuF2Fcs5X6pTP`, READY).
- Gate at that commit: typecheck, lint and prettier clean; 536 unit and simulation tests passing (10 skipped); production build; 38/38 browser tests passing.

## Branch status

| Branch                        | Agent   | Status                                                             | Last report |
| ----------------------------- | ------- | ------------------------------------------------------------------ | ----------- |
| `chore/parallel-development`  | Lead    | docs and ownership checker; awaiting approval to merge into `main` | —           |
| `feature/player-movement`     | Agent 4 | created, not started                                               | —           |
| `feature/vfx-animation`       | Agent 2 | created, not started (Task 0 recommended first)                    | —           |
| `feature/level-design`        | Agent 3 | created, not started                                               | —           |
| `feature/combat-destruction`  | Agent 5 | created, not started                                               | —           |
| `feature/environments-worlds` | Agent 6 | created, not started                                               | —           |
| `feature/ui-progression`      | Agent 7 | created, not started                                               | —           |
| `development/phase-2`         | —       | retired (old mirror of main)                                       | —           |

## What the game has (completed)

- **Movement:** sprint with stamina (+3 m/s, about 5 s bar), slide, two-charge dash, double jump, wall-run and wall-jump, vault, coyote time and buffering, gravity fields, rolling tubes and climb-overs.
- **Courses:** Training plus 9 courses of 192–212 s (reference bot, base simulation). The second part of each course is built from a section library with real turns (4–8 per course), drawbridges, laser gates, collapse runs, slashable-wall tunnels, pillar halls and split routes. The Difficulty Director varies 8 dimensions per encounter.
- **Evolve (the only mode):** collectibles, abilities and synergies, Flux and Flow, the Kinetic Chain, and timed stackable power-ups (Energy Blade, Forward Wave, Blade Burst, Haste, Skybound) with an effects panel.
- **Sword and destruction:** a deterministic blade path, more than 20 breakable kinds with material-specific breaks, walls that open tunnels, blade points, combos, air and wall cuts.
- **Look:** 10 universes (multiverse shifts during runs), ink and toon world shader, three-tone cel effect sprites, impact sized to distance, comic call-outs, framed turns.
- **Progression:** best times, medals (incl. hidden Shift tier), splits, ghost, an S–D rating with tips, objectives, shards, hidden routes, 39 achievements and 15 cosmetics. The save is at version 3.
- **UI:** title, level select with ranks, ready card, HUD, pause, a results screen that fits 1280×720 to 1920×1080, settings and rebinding.

## Known issues and gaps

| #   | Area         | Issue                                                                                                                                                                      | Severity    | Owner                  |
| --- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ---------------------- |
| 1   | levels       | The hand-built first part of every course still runs straight; turns are only in the section-built part.                                                                   | Medium      | levels                 |
| 2   | levels       | No vertical curves: turns are flat.                                                                                                                                        | Low         | levels                 |
| 3   | progression  | Medal times were calibrated on base-simulation runs (no upgrades); with Evolve every run has upgrades, so medals are likely easier than intended.                          | Medium      | levels + ui, with lead |
| 4   | test infra   | The bot cannot play Evolve builds. In a Phase 5 check, with upgrades applied it died on several courses. Upgraded play is covered by unit and targeted browser tests only. | Medium      | lead                   |
| 5   | UI           | A universe-shift call-out can replace a power-up call-out when both fire at once (they share one line).                                                                    | Low         | ui + environments      |
| 6   | effects      | Effect timings and sizes (0.3–0.5 s) are first-pass; judged from stepped stills, not play.                                                                                 | Low         | vfx                    |
| 7   | all          | No human playtest of the last several phases; no frame-rate measurement on a real GPU (tests use software rendering).                                                      | High (risk) | lead / QA              |
| 8   | architecture | `Game.ts` mixes effects, HUD, environment and loop code (see Task 0).                                                                                                      | Medium      | lead + vfx             |
| 9   | docs         | `README.md` feature list is outdated (mentions four places to run, 22 achievements).                                                                                       | Low         | lead                   |
| 10  | replay       | The ghost replays your best run including its upgrades, so it varies with build.                                                                                           | Low         | ui / lead              |

## Integration log

| Date | Branch | Merge commit | Tag | Result |
| ---- | ------ | ------------ | --- | ------ |
| —    | —      | —            | —   | —      |
