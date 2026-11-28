# 07 · Enemies and bosses

Status: proposal for review (Phase 0).

Today the game has no enemies: the sentinel statues and targets are stationary breakables, and there is no player health. Everything in this document is new.

## Player health: Integrity

- **Five pips**, in campaign levels only. The existing time-trial courses have no enemies and no Integrity.
- A normal hit costs one pip, a heavy hit two. One pip returns after five seconds out of danger.
- At zero you restart from the last checkpoint with full Integrity; the current encounter resets, boss phases already beaten stay beaten.
- Falls respawn you as now, without costing a pip, but count against the Integrity part of the rank.

## How enemies think

- **Detect.** A sight cone and a short hearing radius. Unaware enemies can be passed or struck first.
- **Pursue.** Each encounter has authored floors and jump links; enemies path across those. They do not leave their encounter, so a level cannot be dragged along behind the player. Flyers steer freely inside a volume.
- **Attack.** Every attack has a visible wind-up of at least 0.4 seconds, a sound, and an edge-of-screen marker when it comes from off screen.
- **React.** Hits stagger; heavy hits knock back; armour and shields change the reaction.
- **Fairness.** At most two enemies attack in melee at once and one fires at once; the others circle. Nothing kills from full Integrity in one hit.
- **Deterministic.** Enemies run on the same fixed tick as the rest of the simulation, with seeded choices, so tests and replays stay exact.
- **Budget.** Up to 8 thinking at once (12 for swarms). The rest wait their turn.

## Roster

| Enemy                  | First seen                | Role           | What it does                                                    | The answer                                                                  |
| ---------------------- | ------------------------- | -------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------- |
| **Stalker**            | 1-1                       | Fast melee     | Circles, then lunges after a crouch                             | Sidestep and cut; two light hits                                            |
| **Bulwark**            | 1-4                       | Shielded       | Advances behind a tower shield; bashes                          | Flank, slide past, heavy hit, Breaker, or tear the shield off with the Lash |
| **Lancer**             | 2-1                       | Ranged         | Paints a line for 1.2 s, then fires along it; relocates         | Break line of sight, close fast, or out-shoot it                            |
| **Skimmer**            | 2-5                       | Flyer          | Strafes, then dives                                             | Cut it during the dive; Arc Caster; air and wall cuts                       |
| **Forgehand**          | 3-1                       | Armoured heavy | Slow slams with a shockwave ring                                | Jump the ring; hit the back core; Breaker cracks the armour                 |
| **Tinker**             | 3-4                       | Support        | Deploys turrets, repairs and shields others, flees              | Kill it first                                                               |
| **Shardback**          | 4-1                       | Ambusher       | Burrows; erupts under a ground tell; armoured front             | Bait the lunge, hit the soft back                                           |
| **Bloomcaster**        | 4-4                       | Area denial    | Lobs spore pools that slow                                      | Keep moving; dash in between volleys                                        |
| **Null**               | 4-7 (as a field from 2-4) | Defensive      | Projects a stasis bubble that slows you and shelters others     | Pop the bubble at range or with a slam; it is fragile                       |
| **Echo**               | 5-3                       | Mirror         | Replays your own last five seconds of movement and attacks      | Change your line; it can only do what you did                               |
| **Archivist**          | 5-2                       | Elite          | Parry stance against frontal hits, short blinks, a plating beam | Switch weapons; parry it back with the Gauntlets                            |
| **Perfected** variants | Chapters 5–6              | Elite          | Each earlier type with one extra move                           | As before, with less margin                                                 |

Every type has its own model, animation set, attack tells, hit reactions and a break-apart defeat in the game's existing destruction style.

### Recurring and mini-bosses

- **Sable** (1-7, 4-9). A runner's duel: she moves like the player. Fights end by story, not by a kill.
- **Chorus seedling** (4-7). A small three-headed preview of the chapter boss.
- **Twin Archivists** (5-9). Two elites that cover each other's parries.

## The six bosses

Each has its own arena, model, tells, sound and defeat sequence, and tests what the chapter taught. A lost phase restarts that phase, not the fight.

### 1 · The Gatekeeper (Halcyon, 1-10)

- **What.** A thirty-metre stone colossus astride the Tower.
- **Arena.** A ring terrace, bell frames, and its own arms.
- **Phase 1.** Sweeps and stomps with long tells. Cut the four seals at its ankles.
- **Phase 2.** After each slam its arm rests on the terrace: wall-run up it and cut a shoulder seal while Stalkers drop in.
- **Phase 3.** Cut the bell ropes to stagger it, then run its spine to the head.
- **Defeat.** It freezes mid-fall as the Stall takes Halcyon.

### 2 · Tidemother (Maren, 2-10)

- **What.** A serpentine pump engine in a flooded amphitheatre.
- **Phase 1.** Sweeping beams across the seating tiers. Cut three intake hoses.
- **Phase 2.** The water rises: fight from drifting debris while Lancers fire, and turn the lighthouse beam on its casing.
- **Phase 3.** The arena drains into a vortex. Slide the whirlpool after its core and strike on the way down.
- **Defeat.** The rain stops.

### 3 · Regent Anvil (Emberlock, 3-10)

- **What.** An armoured overseer with a forge hammer, on a rotating platform.
- **Phase 1.** Learn the slam rings. Bait slams onto the press plates to crack his armour.
- **Phase 2.** The platform spins and its conveyor ring starts; Tinkers place turrets. Use the rails to flank.
- **Phase 3.** Molten metal rises. Cut the crane cable to drop ingots, then launch to finish.
- **Defeat.** The foundry's clock stops for the first time.

### 4 · The Chorus (Vireo, 4-10)

- **What.** A five-headed crystal growth, half plated, singing in pain.
- **Phase 1.** Each head sings a beam. Turn crystals to send beams back and sever heads.
- **Phase 2.** Severed heads regrow as Shardback eruptions; a storm arrives.
- **Phase 3.** The bowl shatters into floating shards in the wind. Reach the heartbloom.
- **Defeat.** Not a kill. The song resolves and ends.

### 5 · Warden-Prime (the Gallery, 5-10)

- **What.** The Curator's perfected echo of Sable.
- **Arena.** A mirrored floor at the top of the Prime Stair.
- **Phase 1.** A blade duel; she replays the moves you have used most.
- **Phase 2.** Gravity flips on a rhythm; the fight continues on walls and ceiling.
- **Phase 3.** Stasis sweeps cross the arena. Break the mirror anchors to end the symmetry.
- **Defeat.** The echo shatters. Sable's own plate cracks, but does not open yet.

### 6 · The Curator (the Zero Plate, 6-10)

- **What.** Ilan Voss, the First Runner.
- **Phase 1.** The arena becomes each plated world in turn; each form uses that chapter's rule. Any weapon works; the matching one is easier.
- **Phase 2.** He stops time. Only speed keeps you moving: slow down and you freeze.
- **Phase 3.** He runs. Chase him down the First Line as it tears.
- **Phase 4.** A last exchange, with The First Line briefly manifest in your hands whether or not it is unlocked.
- **Defeat.** He is outrun, not destroyed. He opens his hand.

## Difficulty curve

- New enemy types arrive one at a time, alone first, then mixed.
- Chapter 1 never mixes more than two types. By Chapter 6 an encounter may mix five.
- Every encounter can be finished with the sword. Later weapons shorten fights; they are never required, because a weapon may still be locked behind missing shards.
- A difficulty setting (Story, Standard, Hard) scales enemy damage and tells. Ranks are recorded on Standard and Hard.
