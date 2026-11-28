# 08 · Technical architecture and roadmap

Status: proposal for review (Phase 0). Based on an inspection of `main` at `6dcaa3e`.

## 1. What exists today

| Area                                          | Today                                                                                                                            | Consequence for the campaign                                          |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Size                                          | About 51,000 lines of TypeScript; 669 unit and simulation tests, 45 browser tests                                                | A solid base, and a lot to keep working                               |
| Levels                                        | 9 courses and a training gym, each one lazy-loaded module of 260–490 lines                                                       | Lazy loading already exists and scales to 60                          |
| Level builder                                 | A section library for **linear racing lines** (runway, gaps, wall chain, stairs, chute, turn, pillar hall, split route, finale…) | No arenas, rooms, vertical shafts or open spaces yet. The biggest gap |
| Level length                                  | About 190–210 seconds for the reference run                                                                                      | Campaign levels are three to five times longer                        |
| Entities                                      | Movers, rotators, collapsing floors, blink panels, hazards, boosts, jump pads, gravity, fields, structures, impulses             | Good coverage for traversal mechanics                                 |
| Enemies, health                               | None. Sentinels and targets are static breakables                                                                                | The whole combat layer is new                                         |
| Weapons                                       | One sword, wired directly into the simulation                                                                                    | Needs a weapon interface before a second weapon can exist             |
| Destruction, effects, comic call-outs, camera | Built in the last passes, driven by one event bus (`src/core/presentation.ts`)                                                   | Reused as they are; new weapons and enemies plug into the bus         |
| Looks                                         | Ten world treatments and a live world-shift system                                                                               | The art base for six chapters                                         |
| Rating                                        | D to S from a 0–1,000 score (pace, blade, flow, clean, extras)                                                                   | Extended, not replaced                                                |
| Cosmetics                                     | Five slots, unlocked by achievements                                                                                             | Extended with ownership and purchase                                  |
| Save                                          | Browser local storage, version 3, validated on load, corrupt saves backed up; ghosts in IndexedDB                                | Sufficient, with the additions in section 4                           |
| Audio                                         | Entirely synthesised in code; no audio files                                                                                     | New sounds are designed in code too                                   |
| Simulation                                    | Deterministic fixed tick, no randomness                                                                                          | Enemies must follow the same rule                                     |

## 2. What is kept exactly as it is

- All movement, the nine existing courses, their checkpoints, medal times, best times and ghosts. They become a **Trials** section of the menu, untouched.
- The sword, its forms and the sword power-ups.
- Graphics presets and comfort settings.
- The single play mode. Campaign levels run on the same Evolve layer as the courses; no second mode is introduced.

## 3. New systems

### A. Campaign data

```
Chapter { id, name, tagline, look, levels[10], weapon, story }
CampaignLevel { id: 'c1-01', kind, zones[], objectives, par, rankWeights,
                shard, optional[2], secrets[], rewards, story beats }
```

Metadata is always loaded; each level's geometry is its own lazy chunk, as now.

### B. Levels made of zones

A campaign level is 3 to 6 **zones** joined by gates. A gate is a checkpoint and a loading boundary: only the current zone and the next one exist at any moment. This keeps memory, draw calls and physics at today's levels however long the level is.

New zone builders alongside the existing course builder:

- **Arena** (walled floor, cover, traps, spawn points).
- **Room graph** (connected rooms and corridors, for exploration and puzzles).
- **Shaft** (vertical ascent or descent).
- **Moving stage** (barges, trains, striders).

### C. Objectives

A small engine for: reach, clear, destroy N, survive T, defend, escort a charge, escape a pursuing hazard, and puzzle states. Drives the HUD objective line and level completion.

### D. Combat

- **Integrity** on the player (campaign only).
- **Enemies** as simulation entities with tick-based state machines, authored floors and jump links for movement (07). No general navigation mesh: reliable and cheap, at the cost of authoring each encounter space.
- **Weapon interface** in the simulation; the sword becomes its first implementation, unchanged in behaviour and covered by the existing sword tests.
- **Bosses** as scripted multi-phase encounters on the same foundations.

### E. Story

Comms captions, comic-panel sequences, collectible pages and an Archive screen (01).

### F. Economy and shop

Credits, six-rank scoring by level kind, the results screen, ownership, the shop with live previews (05, 06).

### G. Hub

A 3D scene (the Relay deck) with camera stations: Campaign map, Armoury and shop, Archive, Trials, Settings. Stations, not free walking, to stay inside the performance budget; it is the menu, set in the world.

## 4. Save data

Version 4, additive over version 3. Nothing existing is renamed or removed.

```
campaign: { levels: { [id]: { done, bestTime, bestScore, bestRank, shard,
                              objectives[], secrets[], pages[] } },
            chaptersDone[], weapons[], lastWeapon, difficulty, storySeen[] }
wallet:   { credits, earnedTotal, spentTotal }
owned:    string[]            // shop items
loadout:  { [weapon]: { tier, finish, effect, trail, flourish }, runner: {...} }
```

Safeguards:

- **Migration** from version 3 fills the new blocks with defaults and keeps every existing record. Tested against saved fixtures of versions 1, 2 and 3.
- **Validation** of every field on load; bad fields fall back individually, so one bad value never wipes a save.
- **Rolling backup**: the last good save is kept under a second key and restored automatically if the main one fails to load.
- **Export and import** of the save as a text code from Settings, so progress can be moved between browsers.
- **Reset progress** only from Settings, behind a typed confirmation.
- **A new build never resets progress.** If a level's layout changes, only that level's best time is cleared, as today.

Local storage remains sufficient: the full campaign save is a few tens of kilobytes. Its real limits are that it is per browser and is lost if the player clears site data; export and import covers that. Cloud saves would need accounts and a server, and are out of scope unless asked for.

## 5. Testing strategy

| What                         | How                                                                           |
| ---------------------------- | ----------------------------------------------------------------------------- |
| Every level builds           | Automated: no overlapping solids, spawn valid, gates connect, shard reachable |
| Every level can be finished  | A campaign test runner completes all objectives of each level                 |
| Every shard can be collected | A second scripted route per level                                             |
| Enemy behaviour              | Unit tests per type: detect, pursue, tell, attack, react, defeat              |
| Progression                  | Chapter and level locking, replay, missing-shard handling, weapon assembly    |
| Economy                      | Each reward paid once, rank differences, shop rules (06)                      |
| Persistence                  | Migration fixtures; browser test across a page refresh                        |
| Performance                  | A budget per zone, measured in the browser tests on the low preset            |
| Existing game                | The current 669 + 45 tests keep passing at every phase                        |

Automated tests cannot judge whether a level is fun, fair or the intended length. See Risks.

## 6. Performance budget

- Per zone, on the low preset: no more than today's heaviest course view (about 350 draw calls, 350,000 triangles).
- At most 8 enemies thinking at once (12 for swarms).
- Only the current chapter's models and sounds are loaded; levels load on entry and are released on exit.
- Fragments, sprites and particles stay inside the pools introduced in the last pass.

## 7. Roadmap

Each phase ends with typecheck, lint, the full unit suite, the build and the full browser suite passing, and is pushed and deployed only then.

| Phase            | Scope                                                                                                               | Done when                                                                     | Visible to players                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------- |
| **0**            | This design                                                                                                         | Approved                                                                      | Nothing                               |
| **1 Foundation** | Campaign data, save v4, chapter and level select, unlock rules, shard tracking, zones and gates, objectives engine  | Progression and save tests pass                                               | Nothing (campaign entry stays hidden) |
| **2a Slice**     | Integrity, Stalker and Bulwark, weapon interface, levels 1-1, 1-2 and 1-8 at full length, basic results and Credits | The three levels pass completion tests and **you have played and timed them** | Hidden                                |
| **2b Chapter 1** | The other seven levels, Sable, the Gatekeeper, story panels, Twin Fangs and its assembly                            | All ten levels complete and tested                                            | Campaign opens with Chapter 1         |
| **3 Economy**    | Full Credits and ranks, results screen, shop with previews, tiers for the first two weapons, runner cosmetics, hub  | Shop tests pass                                                               | Shop and hub                          |
| **4**            | Chapters 2 and 3: water, rails, new enemies, two bosses, Arc Caster, Breaker                                        | Twenty levels complete and tested                                             | Chapters 2, 3                         |
| **5**            | Chapters 4 and 5: wind, tether, gravity, echoes, two bosses, Tether Lash, Rift Gauntlets                            | Twenty levels complete and tested                                             | Chapters 4, 5                         |
| **6**            | Chapter 6: thaw levels, the Curator, the ending, The First Line                                                     | Ten levels complete and tested                                                | Chapter 6                             |
| **7 Polish**     | Full-campaign test pass, balance, performance, remaining shop tiers                                                 | Everything in section 5 passes                                                | Final                                 |

While later chapters are unbuilt, the chapter screen shows them as locked silhouettes. Finishing the last available chapter says plainly that the next one is not out yet. Nothing is shown as playable that is not.

## 8. Size, honestly

This is by far the largest piece of work asked of this project.

- **Layout work.** Sixty levels of 3 to 6 zones is roughly 250 hand-built zones. The game today has nine courses.
- **Systems.** Six new weapons, about eleven enemy types, six bosses, a shop of 119 items with 28 weapon models, a hub, a story layer.
- **Rough cost.** Using the last pass (three specialist agents plus integration) as one unit, my estimate is:

| Phase                       | Units (rough) |
| --------------------------- | ------------- |
| 1 Foundation                | 0.5           |
| 2 Chapter 1, with the slice | 2             |
| 3 Economy, shop, hub        | 1             |
| 4 Chapters 2 and 3          | 4             |
| 5 Chapters 4 and 5          | 4             |
| 6 Chapter 6                 | 2.5           |
| 7 Polish                    | 1             |
| **Total**                   | **about 15**  |

These are estimates, and could be off by half in either direction. Chapter 1 costs the most per level because it builds the kit every later level uses.

How the cost is kept down: one chapter at a time; a level kit built once in Phases 1 and 2; at most two helpers at a time, on files that do not overlap; this design as the fixed brief, so nothing is re-decided mid-build.

## 9. Risks

1. **Level length against filler.** Eight to fifteen minutes of real content per level is the brief's target and the hardest promise here. The slice (2a) builds three levels at full length so the length can be judged before 57 more are built to the same pattern.
2. **Nobody but you can playtest.** I can prove a level builds, completes and performs. I cannot tell whether a fight is fair or a level drags. Each chapter needs you to play it before the next begins.
3. **Enemy movement in 3D.** Authored floors keep it reliable but limit enemies to prepared spaces; they will not chase across a whole level.
4. **Seven weapons through every system.** Each must work with breakables, power-ups, ratings, effects and both body views. This is the main reason weapons arrive one per chapter.
5. **Performance with combat.** Enemies, effects and destruction together; the zone budget and the enemy cap are the guard.
6. **Scope drift.** Sixty unique levels is a strict requirement; the design in 03 is the check. A level that cannot be built as designed is redesigned in the document first.

## 10. Decisions needed before Phase 1

1. **Approve or change** the story, chapters, weapons and level list.
2. **Slice first** (recommended): build Phase 1 and the three-level slice, then you play it, before committing to the rest.
3. **Level length.** Keep 8–15 minutes as the target, to be confirmed by timing the slice.
4. **Release by chapter** (recommended) or hold everything until all sixty are done.
5. **Seven weapons** (sword plus six) is the reading used here.
6. **Existing courses become Trials**, unchanged.
