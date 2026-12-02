# Overhaul Phase 3: boss combat (2026-12-02)

## The root cause of "bosses just stand there"

Every stage boss had a leash. The Tidemother in her pool and the phase bosses on their decks fight from across a gap. A fight's leash sends its enemies home 3 s after the runner is more than 14 m from the fight's floors, and the runner is always that far from these bosses. So each boss attacked once, then went idle for the rest of the fight. A boss on its own stage now has no leash (`Fight.ts`).

## Movesets, combos and openings (`src/combat/kinds/anvil.ts`)

Each phase boss fights in combos of 3–4 attacks, with a rest between attacks in which it strides to keep level with the runner. After each combo comes an **opening**: 3.6 s in phase 1, 3.3 s in phase 2 and 3.0 s in phase 3. During an opening the boss is spent, sags and pulses, and attacks nothing. The bar reads "Opening! … now".

**Its targets are guarded outside openings.** A blow on a lock, chain or seal rings off until the opening (`Simulation.shielded`). A phase now takes 27–49 s; before, the runner could run straight through it in 10–16 s.

| Boss | Attacks | How to beat them |
|---|---|---|
| Regent Anvil | Shockwave (a lane), stomp (the whole floor) | Jump |
| The Chorus | Chord: three lanes fanned out. Resonance: a ring running out across the floor at 20 m/s | Slip between the lanes, jump the ring as it passes |
| Warden-Prime | Thrust: a fast, narrow lane with a 0.85 s wind-up. Sweep: the lance swept low across a 80° arc | Sidestep the thrust, jump the sweep |
| The Curator | Gallery: five frames thrown in a fan. Stasis: three patches of floor marked where the runner is going | Find the gap in the fan, get off the marked floor |

The combos grow longer and change order phase by phase. Knockback is kept low (2–4) so a hit never throws the runner off a 12 m platform.

## Telegraphs and feedback

- The boss publishes where each attack will land (`BossState.tells`). The view draws it on the floor in the boss's colour. The fill grows through the wind-up and is solid while the attack is out. Marked floor to step off is yellow.
- Every attack winds up and fires the boss's model: the Chorus's rings, Prime's lance, the Curator's frames and the Anvil's maul.
- A ring or stasis landing sends out a shock wave with a small camera shake.
- **Finisher:** when the last target falls, a large shock wave and a heavy camera shake bring the boss down.

## Autopilot

`CampaignBot.dodgeBoss` reads the boss's floor marks:
- it jumps a wave, ring or sweep as it arrives;
- it steps sideways out of a lane, or outward off a disc;
- it faces the target it is waiting to cut;
- it walks back to its spot after a knockback.

## Checks

- Lint passes. Unit tests: 41 files, 570 tests, all passing. Production build passes.
- **Simulation suite:** 925 pass, 119 fail. There are no new failures, and five fixed: the 1-4 main and shard routes, the 1-5 shard route, and the 4-5 and 6-5 main lines.
- **New test `tests/sim/bosses-phase.test.ts`:**
  - every boss has its own attacks, and every phase a combo;
  - each phase of the Anvil, Chorus, Prime and Curator is survived and won with no deaths;
  - each phase takes more than 20 s.
- The Tidemother and Gatekeeper boss zones finish with no deaths.
- **Browser:** the floor marks are drawn (the Curator's fan of five lanes, the Anvil's shockwave line), and openings read on the bar.

## Found for later phases

- The cut-point boxes stand between the runner and the boss's deck, so they hide the boss while the runner is cutting (Phase 6 arenas).
- Multiverse shifts still change the art style in the middle of boss fights (Phase 5).
