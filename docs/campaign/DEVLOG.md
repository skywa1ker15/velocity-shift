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
