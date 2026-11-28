# Campaign development log

Newest first. One entry per milestone or significant decision.

## 2026-11-29 · M0 started

- Owner approved the eight design documents and authorised autonomous development of the whole campaign.
- Validation against the code (`main` @ `6dcaa3e`): lazy-loaded level chunks exist; the level builder is linear (no arenas, rooms or shafts); a waypoint bot with ordinary inputs already proves courses completable and can do the same per zone; the simulation is a single class with a fixed tick; no enemies, health or second weapon exist; save is version 3 in local storage with validation.
- Decision: zones are separate levels joined by a shift (see ROADMAP).
- Added `src/campaign/contract.ts` (shared types), `LevelData.campaign`, `Simulation.combat` and `Simulation.finishGate` (both inert for courses).
