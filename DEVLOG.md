
## 2026-12-02 — Overhaul Phase 2: boss models and animation
New figures for the Chorus, Warden-Prime and the Curator, each with wind-up, strike, flinch, wear and defeat states. The Anvil reacts to damage too. Every boss now spawns within 40 m of its trigger (a new unit test checks it). The run pass no longer clutters boss zones. See docs/campaign/OVERHAUL-PHASE-2.md.

## 2026-12-02 — Overhaul Phase 3: boss combat
Fixed the root cause of idle bosses: stage bosses had a 14 m leash and went home 3 s into every fight. Each phase boss now has its own moveset in combos (the Chorus: chords and rings; Prime: thrust and sweep; the Curator: frame fans and stasis), followed by openings. Targets are guarded outside openings. Telegraphs are drawn on the floor, plus a finisher, and the autopilot dodges. See docs/campaign/OVERHAUL-PHASE-3.md.
