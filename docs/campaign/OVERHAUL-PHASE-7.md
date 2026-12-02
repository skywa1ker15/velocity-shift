# Overhaul Phase 7: polish, balance, tests and QA (2026-12-02)

The last phase of the boss and level overhaul. It fixes the defects the earlier phases left open, brings the test suites up to five runs a chapter, and checks the whole campaign end to end.

## Pop-up words no longer stack

- **One callout at a time** (`ComicLayer.show`). A new word replaces the one on screen. The exception is a bigger word that is still fresh: it keeps the screen, and the smaller one is dropped. Before this, "UPSIDE DOWN!", "POWER UP!" and a smash word could land on top of each other.
- **The run pass spaces its words out** (`spice.ts`). Of the words it places within 14 m of each other, only the first is kept.

## Route and level fixes

These were found by the autopilot playing every run, its main line and its shard route, in a real campaign session.

| Where | What went wrong | Fix |
|---|---|---|
| Every run of Chapters 1–3 | Evolve carried over from a run's first half into its second. A Spring jump overshot the roofs, steps and stepping stones the second level was built for. | Evolve starts again where the run's second level begins (`CampaignSession.completeZone`). |
| Anywhere Spring or Skybound is active | The autopilot jumped as high as it could, overshooting short steps. | It lets go of the jump at plain height, unless the landing is higher or a plain jump would fall short (`Bot.step`). |
| 1-2 / 1-3 barges | While waiting to arrive, the autopilot walked back to where it boarded and stepped into the canal. | It only walks back while waiting at a target it is cutting (`CampaignBot`). |
| 2-9 echo stones | The take-offs zigzagged further off the line stone by stone. | A `line` take-off aims at the next landing (`Bot`, `echo.ts`). |
| Chapters 1–3, run pass | A low-gravity pocket over a jump pad (1-5) or a route jump (3-6, 1-6) threw the runner past its ledge. Haste before a boarding wait (1-6's dish arm) made the runner arrive too fast to stop. | Those pockets and Haste pick-ups are dropped, with their words. Nothing else in the pass moves, so the measured routes stay as they were. |
| 1-4 culvert landing | It ran into the next lane (an overlapping collider). | It stops where the lane starts. |
| 2-3 wharf | A jump off the crane in the fight carried the runner over the low wall into the canal. | A railing on the crane's corner. |
| Chapters 4–6 shard ledges | Dropping back off the ledge at full speed overshot the line. | The platform is 6 m longer, so there is room to come round. |

## Balance

- **Generated fights are at most four enemies, in two waves of two** (`generated.ts`). Five at once, two of them heavy, was more than a player with human limits could win on Standard. Three fights at the end of Chapters 5 and 6 were never won. Every fight is now won on Standard.
- **Par re-measured.**
  - Chapters 4–6: every run (`GENERATED_PAR`).
  - Regent Anvil's level (3-10): 113 s became 162 s, because the Phase 3 combos and openings make the fight longer.

## Text and progress (audit low items)

- **Level-rule goals** ("no falls", "under a time") in Chapters 1–3 are now scored under the old level they were written for, like the other optional goals. They used to be scored under the run's id, so they never matched the run's list. *Audit item 16.*
- **Run text** is already each run's own (`RUN_TEXT`), so item 15 was closed by Phase 1.
- **Old progress is not carried over.** *Audit item 17, left as it is.*
  - Save records from before the restructure use the same ids (`c1-01` … `c1-05`) for different content: old levels then, two-level runs now.
  - A save cannot tell which is which, so moving them could unlock the wrong runs.

## Tests brought up to five runs a chapter

- **New helper:** `tests/sim/source-levels.ts` finds an old level's zones and metadata inside its run.
- **Rewritten for runs:**
  - the per-level tests: Chapter 1a, 1b and polish, 1-1 and 1-2, and Sable's chase;
  - the runtime and wiring tests.
- **Browser tests:** chapter select, level select, results, HUD, the loading card, the story seeds and the shard reveal now expect five runs a chapter.
- **Weapons test:** every weapon is built now, so it checks what is owned instead.
- **Browser tests by old level id** (bosses, Chapter 1a and 1b, polish, length) start the run that level is in, at its first zone (`__vs.debugSourceLevel`). Two other browser tests were updated for earlier phases' changes:
  - Chapter 1 levels may now shift among the chapter's own looks (Phase 5).
  - Boss objectives now say how to reach the targets (Phase 3).

## Performance sweep

Each boss stage and a sample of routes from every chapter, at 1280×720 on the High preset, with the autopilot playing.

| Measure | Result | Budget |
|---|---|---|
| Draw calls | 111–172 | 400 |
| Triangles | 55k–133k | — |

Frame times can't be judged here: the test browser renders in software. Nothing in this phase adds geometry.

## Checks

| Check | Result |
|---|---|
| Lint | clean |
| Unit tests | 573 passed |
| Build | passes |
| Simulation tests | 1,066 passed, 0 failed (124 failing at the start of the overhaul) |
| Browser tests (all 19 files) | all pass; the long capture-only tests skip without their environment variables |
