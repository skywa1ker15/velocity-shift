# Campaign roadmap (living document)

The owner has authorised building the whole campaign described in `01`–`08` autonomously. This file is the plan and its status; `DEVLOG.md` is the history; `HANDOVER.md` is the exact state for resuming.

Legend: ☐ not started · ◐ in progress · ☑ done and verified (tests pass, merged to `main`, deployed where noted).

## Decisions taken (owner delegated these)

- Seven weapons: the sword plus one per chapter.
- The nine existing courses and the gym become **Trials**, unchanged.
- **Zones.** A campaign level is 3–6 zones. Each zone is an ordinary level (`LevelData` with a `campaign` block) run by the existing simulation; passing a zone's exit "shifts" the runner to the next zone, carrying the run's state. This replaces streaming two zones at once (doc 08 §3B): same player experience, far less risk, and it fits the fiction (a Shiftrunner shifts along the line).
- **Release.** Production stays on the current game until Chapter 1 is complete; then the campaign opens chapter by chapter. Unbuilt chapters are shown locked and say so.
- Contract-first parallel work: shared types in `src/campaign/contract.ts`; each specialist owns disjoint files.

## Milestones

| #   | Milestone                                                                                                                                                                                          | Status |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| M0  | Phase 0 validation, contract, project documents                                                                                                                                                    | ◐      |
| M1  | Foundations: campaign core and save v4; combat simulation (Integrity, enemy framework, Stalker, Bulwark, weapon interface); zone runtime and level kit with levels 1-1 and 1-2; enemy presentation | ☐      |
| M2  | Chapter 1 complete: campaign UI and HUD, results, story panels; Twin Fangs; levels 1-3 to 1-9; Sable; the Gatekeeper; weapon assembly. **First campaign deploy**                                   | ☐      |
| M3  | Economy, shop (119 items), cosmetics applied in game, the Relay hub                                                                                                                                | ☐      |
| M4  | Chapter 2 (water, Lancer, Skimmer, Tidemother, Arc Caster)                                                                                                                                         | ☑      |
| M5  | Chapter 3 (rails, conveyors, Forgehand, Tinker, Regent Anvil, Breaker)                                                                                                                             | ☐      |
| M6  | Chapter 4 (wind, bounce, tether, Shardback, Bloomcaster, Null, the Chorus, Tether Lash)                                                                                                            | ☐      |
| M7  | Chapter 5 (gravity, thaw pulses, Echo, Archivist, Warden-Prime, Rift Gauntlets)                                                                                                                    | ☐      |
| M8  | Chapter 6 (thaw levels, perfected variants, the Curator, the ending, The First Line)                                                                                                               | ☐      |
| M9  | Whole-campaign pass: all 60 levels complete and shard-accessible in tests, balance, performance, documentation                                                                                     | ☐      |

## Definition of complete (from the owner)

All 60 levels playable; six chapters; story and ending; seven weapons; all enemies and six bosses; progression and economy; 119 shop items; the hub; save migration and persistence; Trials intact; full test suite passing; production build; performance checked; deployed; documentation accurate.
