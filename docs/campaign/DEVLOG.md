# Campaign development log

Newest first. One entry per milestone or significant decision.

## 2026-11-29 · M0 started

- Owner approved the eight design documents and authorised autonomous development of the whole campaign.
- Validation against the code (`main` @ `6dcaa3e`): lazy-loaded level chunks exist; the level builder is linear (no arenas, rooms or shafts); a waypoint bot with ordinary inputs already proves courses completable and can do the same per zone; the simulation is a single class with a fixed tick; no enemies, health or second weapon exist; save is version 3 in local storage with validation.
- Decision: zones are separate levels joined by a shift (see ROADMAP).
- Added `src/campaign/contract.ts` (shared types), `LevelData.campaign`, `Simulation.combat` and `Simulation.finishGate` (both inert for courses).

## 2026-11-29 · M1 specialists reporting

- **Campaign core and save** merged (`campaign/core` @ `a5dad26`): 60 level entries, progression, scoring, rewards, 119-item catalogue, save version 4. 190 new tests.
- **Combat simulation** merged (`campaign/combat` @ `be14ddb`): Integrity, enemy framework, Stalker, Bulwark, fights, weapon interface, combat bots. 104 new tests; a per-tick hash of all ten courses is identical to `main`.
- Known issues to carry into the Chapter 1 balance pass:
  - Enemies rarely land a hit on a runner who keeps moving (a runner circling at a sprint was not hit in 40 s), and a fast swordsman can stun-lock Stalkers. Enemies need attacks that can catch a moving runner.
  - Enemies have no body collision with the runner (only a raised shield blocks).
  - Evolve abilities do not hurt enemies; enemy cuts do not feed the sword's combo statistics.
  - Weapon keys (1–7, alternate attack) are not in the Settings rebinding page yet.
  - No projectile system yet (needed for the Lancer and the Arc Caster in Chapter 2).
- **Enemy and shard presentation** merged (`campaign/enemy-view` @ `0bc2fba`): one skinned mesh per enemy (about 1,650–1,900 triangles, 1 draw call), animation from `EnemyState`, ground and edge tells, hit, guard-break and defeat effects, sounds, the Keystone shard. 45 new tests. Driven only by puppets so far.
- To do when combat and views meet (Chapter 1 combat pass): the simulation must fill `EnemyState.reach` so ground markers match real attacks (the view's defaults are lunge 5.5 m × 1.3 m, bash 2.8 m arc); set `blocked` on hit events; hold `alert` about 0.7 s after waking; statue stone colour to be tuned for Halcyon.
- **Zone runtime, level kit and levels 1-1, 1-2** merged (`campaign/levels` @ `e93e2e7`): `ZoneRuntime`, `CampaignSession`, zone shift, kit (zone, arena, rooms, shaft, joins, traverse, supports, dressing, halcyon), completion tests. Autopilot times: 1-1 181.6 s, 1-2 109.6 s (fights stubbed). Heaviest zone: 50 draw calls, 63,006 triangles on low (the heaviest course is 345 and 358,016).
- First merged build (`integrate/m1` @ `58908a2`): a campaign level starts and real enemies fight and are drawn; one browser test fails because the traversal autopilot does not fight. Wiring and a first combat pass are assigned (`campaign/m1-wiring`), and the Twin Fangs with the weapon view pattern (`campaign/fangs`). The campaign interface (`campaign/ui`) is still in progress.
- Review of the level captures: Halcyon reads as its own place (sandstone, tiled roofs, teal shutters, arcades, bell towers), but the play surfaces are wide, flat and bare. Level authors from here on must build denser play spaces: narrower streets, height changes, stalls, steps, clutter and breakables along the line, landmarks close to the path. Levels 1-1 and 1-2 need the same pass.
- Decisions for the wiring pass: campaign zones keep one fixed look per chapter (no random world shifts mid-level); the Evolve layer stays on in zones with its state carried between them.

## 2026-11-29 05:40 UTC · Specialists interrupted and restarted

- All three running specialists (wiring, Twin Fangs, interface) stopped at the same moment on a model usage limit (the limit resets 2026-12-01 10:00 UTC). Wiring and Fangs had produced nothing; the interface specialist left about 7,700 uncommitted lines in `cw-ui`.
- All three restarted on the other available model, continuing in the same worktrees (`cw-wiring`, `cw-fangs`, `cw-ui`). The interface specialist continues from the existing work.
- Lesson for the rest of the project: specialists should commit work in progress on their own branch at sensible points, so an interruption loses as little as possible.
- **Twin Fangs** merged (`campaign/fangs` @ `521873c` → `integrate/m1` @ `31d5bf9`): weapon view pattern (`src/character/weapons/WeaponView.ts`; the sword's view matches the old body to float precision), Fangs simulation (alternating cuts, flurry, Crossfall with refund on kill, glance off shields, stone and metal), paired blades in first and third person, effects, sounds, lettering, power-ups on any weapon. First person with the Fangs: 8,640 triangles, 11 draws.
- Open items from the Fangs: a Crossfall kill briefly puts the eye inside the enemy's break-apart (enemy view should skip pieces near the eye); Fangs cuts on objects count as sword breaks; the third-person cut pose reads weakly from behind; no mastery or flourish yet (shop scope).
- Integration fixes on `integrate/m1` (`9491dc3`): the v3→v4 migration test now expects the player's bindings kept plus defaults for the new weapon keys; the course-composition test's setup timeout raised to 60 s (it builds all nine courses and timed out under load).
- **M1 wiring and first combat pass** merged (`campaign/m1-wiring` @ `2054dcf` → `integrate/m1` @ `3a6f909`): one campaign autopilot (route + combat), real fight state in zones, traps and obstacles in combat, one floor-normalising place, session to save (`completeLevel`, `leaveLevel`, measured par in `runtime/par.ts`), Evolve carried between zones with author power-ups and route-seeded collectibles, fixed chapter look (Chapter 1 = `anime` universe, no random shifts in campaign zones), attacks that lead a moving runner, poise, soft bodies, enemy hits feeding combo, Flux/Flow, the bus and comic call-outs, power-ups and Evolve abilities damaging enemies, a human-limits test bot. 1,139 unit tests pass on its branch.
- **Balance decision.** Chapter 1 fights being easy for a human-limits player (0–0.4 pips lost per fight on standard) is acceptable for its first two levels (difficulty 1–2 of 10). The Chapter 1 levels still to come (Bulwarks from 1-4, groups of five, the survival level, Sable, the Gatekeeper) must raise it, and **hard must differ clearly from standard**. Target for the human-limits bot on standard by 1-8: wins most fights, loses 1–2 pips on average; on hard, loses noticeably more and sometimes dies.
- Agent rules updated: commit trailer is now "Claude Opus 5.5".

## 2026-11-29 09:30 UTC · Interface merged; server restart; browser verification deferred

- **Campaign interface** merged (`campaign/ui` @ `a963132`, fast-forward): chapter and level select, HUD, campaign results, intro cards, settings (difficulty, export/import, typed reset), `CAMPAIGN_RELEASED` flag (off) in `src/ui/campaign/connect.ts`, "Credits" page renamed About. 13 interface browser tests, including a real run of 1-1 from level select to results.
- Fixes on `integrate/m1`: the HUD overlap test now waits and measures inside the page in one step (`96a653f`); vitest `hookTimeout` 60 s for setup hooks that build whole courses (`a5f…`, see git log).
- Unit suite on the merged foundations: 1,162 passed, 16 skipped, after the hook-timeout fix.
- The session's server restarted at about 09:15 and stopped the three Chapter 1 specialists; all three were resumed from their transcripts with their worktrees intact.
- **Browser suite not yet verified.** A run reached 21 of 47 with one failure (the Fangs test, which then passed alone in 1.7 min against a 2 min limit); a second run had the menu and play-flow tests time out at 2 min. The machine is at load ~12 on 2 cores with three specialists running their own browsers, so these results say nothing about the code. The full browser suite will be run on a quiet machine before anything is pushed.
- **Chapter 1 levels A** reported (`campaign/ch1-a` @ `3cc05b2`, not yet merged): 1-3 Aqueduct Run, 1-4 The Undercroft, 1-5 Market of Echoes, 1-6 Signal Climb, and a density pass on 1-1 and 1-2 (`kit/density.ts`). New kit files water, cistern, bazaar, spire, density; `src/entities/campaignEntities.ts` (staged movers, surges and gusts, carried objects, stasis pockets). Heaviest zone 93 draw calls / 118k triangles on low.
- Open items from it, for the Chapter 1 review:
  - **Length.** Autopilot times 1-3 147 s (on target); 1-4 133 s, 1-5 144 s, 1-6 126 s and 1-2 124 s are 26–33% of the design estimate against the 40–50% target. Needs more content (not distance) in those levels.
  - **Difficulty.** The human-limits bot wins every fight on standard and hard, losing 0–1.3 pips; hard is not clearly harder. A combat tuning pass is required (enemy hit rates, hard-mode damage, aggression, group pressure) before Chapter 1 ships.
  - Visual: the aqueduct channel reads as a long uniform teal corridor; the surge wave is a plain box; light shafts are hard rods.
  - Stallholders stay posed when freed; no captures of the new mechanisms in motion.
- **Chapter 1 levels B** reported (`campaign/ch1-b` @ `75baaf7`, not yet merged): 1-8 Lockdown (pump quarter, twelve-sided junction hall with four waves as separate fights, core defence with coolant repairs, vented shard pit, feeder line), 1-9 The Long Stair (archive foot, sliding/crushing stacks with patrols, an added buttress walk, the crown stair with the stuck lift car). New `src/combat/defence.ts` (defended targets, repairs, patrols, sparking panels); kit traps, junction, machinery, archive; presets `halcyonLockdown`, `halcyonArchive`. Autopilot: 1-8 184.5 s (44%, on target), 1-9 160 s (27%, short). Human-limits bot on the 1-8 hall: 0.75–1.38 pips per wave on standard, 1.5–3.25 on hard with occasional downs, so hard is clearly harder there.
- Open items from it: 1-9 short and its fights too easy (statues cut before they wake, weak patrols); traps single-use for the whole hall instead of per wave; the core's health is not on the HUD (`CombatView.defended`, `target` events); no views or sounds for core hits, repairs and sparking panels; steam, blast and vent plumes render as flat coloured boxes.
- Chapter 1 integration branch `integrate/ch1` (from `integrate/m1`): merged `campaign/ch1-a` and `campaign/ch1-b` (keep-both conflicts in the registry, par table and presets). The merge broke 1-4: the levels B branch taught the combat bot to go round cover, and it circled 1-4's Bulwark cover forever. Fixed by limiting the rounding (2.5 s each way, then straight for 3 s; `7be2939`). Still failing there: 1-5 zone 3 (autopilot stuck after the lantern fight, only in the full level run) and 1-6 par (111 s against 127); sent back to the levels A specialist.

## 2026-11-29 ~11:40 UTC · M1 deployed; all ten Chapter 1 levels merged

- **M1 closed.** Full browser suite on `integrate/m1`: 63 passed, 4 skipped (capture tours), 0 failed, in 41 min; unit suite 1,162 passed; typecheck and lint clean. `main` fast-forwarded to `f75811a` and pushed; Vercel production deployment `dpl_6TwymPBJbBmu5C8kAcZ7v3RPoLVs` READY. The campaign entry stays hidden (`CAMPAIGN_RELEASED = false`), so players see the same game plus the About rename.
- **Bosses** reported and merged into `integrate/ch1` (`campaign/ch1-bosses` @ `51c3249` → `3ac032a`): Sable (chase line, chase meter, duel with parries, yield at half), the Gatekeeper (15-bone rig of kinematic colliders, three phases, phase restarts, defeat freeze), levels 1-7 and 1-10, boss markers, target diamonds, intro card, boss bar, 17 synthesised sounds. Human-limits bot: Gatekeeper standard 2.4 pips, hard with deaths; Sable duel 1.4 / 2.6.
- `integrate/ch1` now holds **all ten Chapter 1 levels**; campaign, bosses, Chapter 1, Fangs and combat simulation tests: 343 passed.
- Chapter 1 polish wave started (each in its own worktree from `integrate/ch1`): story layer and weapon assembly (`campaign/story`); combat tuning and effects polish (`campaign/ch1-polish`); length and content pass for 1-2, 1-4, 1-5, 1-6, 1-7, 1-9, 1-10 (`campaign/ch1-length`).
- **Story layer** merged into `integrate/ch1` (`campaign/story` @ `89a3caf` → `6dd213f`): `src/campaign/story/ch1.ts` holds all Chapter 1 comms, pages, panel sequences and "story so far" (`applyStory` swaps text in by id at zone build); panel cinematics player with 19 original SVG panels (opening, Sable and Gatekeeper intros, ending), the Archive, the Twin Fangs assembly over a real-model turntable, a safe trial room, missing-shard feedback, weapon state `'ready'` until the assembly fires or is skipped. 1,324 unit tests and 4 story browser tests passed on its branch.
- Second server restart at ~12:55 UTC stopped the polish and length specialists; both resumed from their transcripts. The interface navigation test was updated now that all ten Chapter 1 levels are built.

## 2026-11-29 evening · Progression milestone (Chapter 1 refinement; no Chapter 2)

- **Keystone shards unlock on finishing a level** (save v5). The hidden shard stays in the level as the **Seeker** find (+150 once); unlocking pays 200 once. A results beat shows the shard rising into the chapter socket. Migration: finished levels gain their shard; an old found shard counts as a Seeker find; nothing is paid twice.
- **Campaign achievements**: framework `campaign/achievements.ts` (tiers paying 100/250/500/1,000 Credits once, lifetime counters in `campaign.stats`), Chapter 1 config `achievements-ch1.ts`; 37 in all (levels, chapter, combat, collection, mastery, one secret). New tab on the Achievements screen; tiered toasts.
- **Shop** (main menu and results): weapons as categories (locked ones shown locked), live 3D preview, Finishes / Effects / Trails, confirmation, owned and equipped states. Finishes are palette swaps of the real models; effects use the blade aura; trails colour sword and Fangs strokes. Cosmetic only.
- **Armoury** and an intro-card weapon choice; the choice is saved and in hand at the start.
- **Enemies**: Skitter (small, fast pack, one hit) and Mason (heavy, slam shockwave that a jump clears, stone front halves light blows, double damage in its opening). Encounter pass `levels/campaign/encounters.ts` introduces them across 1-3 → 1-10. Standard: enemies commit sooner (engage 0.75), token gap 0.18. Evolve carries at most 10 ability levels across a zone shift.
- **Wrong-way warning** from each zone's authored route, off in exploration/puzzle/boss/survival levels and during fights and shifts.
- 1-4 The Undercroft brightened (owner request).
- Pars re-measured: 1-8 191 s, 1-10 201 s.
- Checks: typecheck, lint, 1,334 unit tests, full browser suite (73 + the 5 updated tests re-run green, 17 in the touched specs).
- **Open items**: weapon tiers, flourishes and runner outfits are catalogued but not sold (no models yet); the Mason and Skitter reuse the Bulwark and Stalker rigs at new sizes and palettes rather than their own models; difficulty measured only by bots; no human playtest.

## 2026-11-29 night · Gatekeeper model and visual redesign (Chapter 1 final boss; no Chapter 2)

- **New model** (`character/bosses/gatekeeperModel.ts`) from the owner's reference sheet: a hunched gunmetal mech-golem with a low domed helm and orange V visor, huge rounded pauldrons with orange port rings, four exhaust stacks on the back, a blue chest core with a molten Y crack, a blue-lit spine, red cables, gauntlet forearms with twin glowing canister packs, three hooked talons and a thumb per claw, thick legs with molten cracks and round knee ports, tread feet. 35 bones (the 15 rig bones plus 4 stacks and 16 talon bones), one mesh, ~36,000 triangles (budget `GK_TRIANGLE_BUDGET` 40,000; was under 12,000).
- **Rounded forms** after owner feedback ("too blocky"): `chamfer` is now a rounded box (a box grown by a sphere, cut by rings of planes), limbs read as cylinders, shoulders and helm as domes; round parts use 12–18 sides.
- **Materials**: the cel look is kept rather than physically based maps; variety from three tones, painted metal, soot and cable, and two emissive colours (`lit2`, `GLOW2`, `uLight2`, palette `light2`).
- **Animation on top of the rig** (`GatekeeperView.update` with `GkDrive`): stacks follow the chest and shudder in a wind-up or vent; talons flex at rest, clench in a wind-up, splay on a palm-down, roar or stagger; glow breathes slowly, rises in phase 3, flares on a hit. No strobing.
- **Effects**: glow sprites (core, visor, wrists, stack throats), four electric arcs that crawl smoothly along the gauntlets, embers from the stacks, vent puffs on wake, phase changes, quake and fall (`BossPresentation.ventGk`), a hit flare on a seal cut.
- **Fight unchanged**: colliders, timings, telegraphs and the camera are untouched; the model sits inside `GK_BOXES` (test `inside === 0`).
- Fixes found on the way: a spread `push(...)` in `ink.ts` overflowed the stack on a big figure; faces whose first three corners are collinear got a zero normal (NaN in bloom, a white rectangle on screen) — `partGeometry` now uses the outline's normal and drops faces with no area.
- Debug: `__vs.debugOrbit` frames the camera on a point for captures.
- Checks: typecheck, lint, unit suite 1,336 passed; full browser suite (see commit). In-game captures of every view, the intro, sweep, stomp and slam tells, the roar, rest, stagger and fall. Automated only; no human playtest.
