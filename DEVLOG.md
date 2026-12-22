
## 2026-12-02 — Overhaul Phase 2: boss models and animation
New figures for the Chorus, Warden-Prime and the Curator, each with wind-up, strike, flinch, wear and defeat states. The Anvil reacts to damage too. Every boss now spawns within 40 m of its trigger (a new unit test checks it). The run pass no longer clutters boss zones. See docs/campaign/OVERHAUL-PHASE-2.md.

## 2026-12-02 — Overhaul Phase 3: boss combat
Fixed the root cause of idle bosses: stage bosses had a 14 m leash and went home 3 s into every fight. Each phase boss now has its own moveset in combos (the Chorus: chords and rings; Prime: thrust and sweep; the Curator: frame fans and stasis), followed by openings. Targets are guarded outside openings. Telegraphs are drawn on the floor, plus a finisher, and the autopilot dodges. See docs/campaign/OVERHAUL-PHASE-3.md.

## 2026-12-02 — Overhaul Phase 4: level routes
Each chapter now winds its own way (route.ts: turns, S-bends, climbs and drops, harder later in a chapter); Chapters 1 and 3 keep their tuned rhythm. Chapters 4–6 draw from chapter-weighted decks with two new sections (a fork and a tunnel), have a difficulty curve, and their pars are measured. Fixed checkpoint spacing, a lift run-off, arena run-ins, the shard ledge and the run pass's hazards near the route. Simulation failures fell from 119 to 75 with no new ones. See docs/campaign/OVERHAUL-PHASE-4.md.

## 2026-12-02 — Overhaul Phase 5: chapter identity
Chapters 4–6 have their own families of looks (presets-late.ts), replacing the borrowed Trial skies. The multiverse shifts only among each chapter's own universes and never in a boss's stage. The Tidemother and the Gatekeeper now flash and wear like the other bosses. The registry no longer overwrites measured pars. New unit test chapter-identity covers all 30 runs. See docs/campaign/OVERHAUL-PHASE-5.md.

## 2026-12-02 — Overhaul Phase 6: boss arenas
Each late boss has its own stage: the Chorus's crystal hollow, Prime's gallery and final frame, the Curator's Tear of drifting worlds. Target platforms are wider and have an edge rail, cover from lanes and waves, and catwalks between them. Target frames are open. Fixed flat rings rendering as giant domes everywhere (including the forge stage that hid Regent Anvil). Near scenery is kept off boss stages. See docs/campaign/OVERHAUL-PHASE-6.md.

## 2026-12-02 — Overhaul Phase 7: polish, balance, tests and QA
Pop-up words show one at a time and the run pass spaces them out. Evolve starts again at the second half of a Chapter 1–3 run (a carried Spring overshot routes built without it). The autopilot trims Spring and Skybound jumps when a plain jump reaches. Fixed: the barge wait, the echo stones, pockets and Haste beside jumps and waits, the 1-4 culvert overlap, the 2-3 wharf crane and power-ups near Chapter 4–6 shard ledges. Generated fights now come in two waves of at most two each, and every fight is won on Standard. Pars were re-measured. Level-rule goals are scored under their old level. All old per-level tests were rewritten for five runs a chapter. Simulation suite: 1,066 passed, 0 failed. See docs/campaign/OVERHAUL-PHASE-7.md.

## 2026-12-02 — Player fixes: fights never block the way; replaying levels
Ordinary fights no longer hold up a level. Their clear goals are optional, their barriers are gone, and the gates that waited for the clear open when the fight starts (src/levels/campaign/openFights.ts). Only a boss must be beaten; defend-the-core and survive-the-waves zones are unchanged. Replaying a finished level could fail: if a level was left mid-load, the abandoned load crashed when it resumed, and its error handler quit to the menu, ending whatever had just started, with a false "Locked" toast. A replaced load now stops quietly. New tests: tests/sim/open-fights.test.ts and a browser test in campaign-levels.spec.ts.

## 2026-12-02 — No tasks: levels are combat and parkour
Player request. Outside boss zones, nothing a zone asks for is required any more. Anchors, seals, switches, keys, places to reach and wave clears are all optional. Doors and gates that waited on them are open from the start, and the HUD says "Reach the exit". 1-8's junction core is no longer defended, so its waves come for the runner alone and the run lists "Use every trap" instead of the core objective. Bosses must still be beaten. Every run's objective line now reads "Run and fight your way to the end." (boss runs: "…then bring down the boss."). Roof hops aim along the line, which fixed a fall on 1-9's crown leads, and 1-8's par was re-measured.

## 2026-12-22 — Pure parkour: campaign out, endless run in
Player request. The campaign, bosses, enemies, weapons, shop, armoury and story are deleted with their tests and docs (entries above describe code that is no longer in the tree; it is in git history up to f052ebb). New: src/endless (sector generator, run rules, wrong-way detector, veil between sectors). A sector is an ordinary generated course, so the simulation, scenery and tests all treat it like one; only one is loaded at a time. The generator never puts two turns together, a chute steeper than 6 m in 26 m, or short gap islands straight after a chute: the autopilot failed on each. Save version 6 drops the campaign blocks and archives the old save once.
