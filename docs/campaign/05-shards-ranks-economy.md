# 05 · Shards, ranks and the Credits economy

Status: proposal for review (Phase 0). All numbers are starting values, to be tuned after the first chapter is playable.

## Shards

- **Sixty, one per level.** Called **Keystone shards** in the game, to keep them apart from the three small shards on each existing time-trial course, which stay as they are.
- **Placement.** Never simply at the finish. Each sits behind a wall, off a risky line, inside a timed window or behind an optional challenge (see 03).
- **Model.** A faceted, asymmetric crystal splinter that floats and turns slowly, with a soft glow, a thin orbiting ring of motes and a faint pull on nearby dust. Each chapter tints and shapes its own variant (sandstone gold, wet ink blue, ember, prism, white, woven), all clearly one family.
- **Collection.** Time holds for an instant, the shard folds into a line of light and flies to the HUD counter, with its own sound. Kept even if you die afterwards; banked when the level is finished or left through the menu.
- **Tracking.** Per level, per chapter and overall, with completion percentage. Level select marks each level's shard as found or missing. A found shard is never awarded twice.
- **Replay.** Any completed level can be replayed to fetch a missed shard.

### Weapon assembly

- A chapter's weapon needs all ten of that chapter's shards **and** the chapter's final level completed.
- If shards are missing, the Keystone socket lists the levels that still hold them. The weapon stays locked until they are found; the next chapter opens regardless.
- The assembly sequence is described in 04.

## Ranks

Six ranks: **D, C, B, A, S, S+**, from a score out of 1,000.

| Rank       | D   | C   | B   | A   | S   | S+  |
| ---------- | --- | --- | --- | --- | --- | --- |
| Score from | 0   | 350 | 550 | 720 | 850 | 940 |

The score has five parts. How much each counts depends on the kind of level, so speed is only decisive where speed is the point.

| Level kind             | Time | Combat | Integrity | Exploration | Objectives |
| ---------------------- | ---- | ------ | --------- | ----------- | ---------- |
| Traversal, chase, race | 450  | 100    | 150       | 150         | 150        |
| Combat, survival       | 150  | 400    | 250       | 50          | 150        |
| Exploration, puzzle    | 150  | 150    | 150       | 350         | 200        |
| Mixed                  | 250  | 250    | 200       | 150         | 150        |
| Boss                   | 200  | 350    | 300       | 0           | 150        |

- **Time.** Against a par set per level from an automated reference run, with a generous curve.
- **Combat.** Variety of moves and weapons, chains, use of the environment, and accuracy for ranged weapons. Not kill count alone.
- **Integrity.** Damage taken and falls.
- **Exploration.** The shard, secrets found, pages, share of breakables broken.
- **Objectives.** The level's two optional objectives.

The existing time-trial courses keep their current D to S rating and their medals unchanged.

## Credits

A permanent currency earned only by playing. There is no purchase with real money anywhere in the game.

### What pays

Chapter multiplier **m** = 1.0, 1.1, 1.2, 1.3, 1.4, 1.5 for chapters 1 to 6.

| Source                      | Credits                                | Paid                                    |
| --------------------------- | -------------------------------------- | --------------------------------------- |
| First completion of a level | 300 × m                                | Once                                    |
| Replay completion           | 75 × m                                 | Every time                              |
| Keystone shard              | 250                                    | Once                                    |
| Optional objective          | 100 each                               | Once each                               |
| Secret area                 | 75 each                                | Once each                               |
| Best rank                   | D 0, C 50, B 100, A 200, S 350, S+ 500 | The difference, when you beat your best |
| Enemies                     | 5 standard, 15 elite, up to 150 a run  | Every run (a quarter on replays)        |
| Destruction                 | 1 per 5 objects, up to 40 a run        | Every run (a quarter on replays)        |
| Boss, first defeat          | 600                                    | Once                                    |
| Chapter completed           | 1,000                                  | Once                                    |
| All ten shards of a chapter | 500                                    | Once                                    |

### What a player can expect

Worked from the table above across all sixty levels:

| Player                                            | Credits by the end |
| ------------------------------------------------- | ------------------ |
| Plays straight through (B ranks, half the shards) | about 62,000       |
| Thorough (A ranks, every shard, both objectives)  | about 92,000       |
| Everything at S+                                  | about 112,000      |

The shop's whole catalogue costs 181,800 (see 06). So:

- A straight-through player fully evolves two or three favourite weapons and dresses the runner.
- A thorough player owns about half the catalogue.
- Owning everything takes replays, which pay less each time but always pay. Nothing in the catalogue affects power, so nothing has to be ground for.

### Rules that keep it honest

- One-off rewards are one-off. Replaying the same level for the same shard pays nothing extra.
- Rank bonuses pay only the improvement.
- Credits never go below zero and are never removed except by a confirmed purchase.

## End-of-level results

Shown in the game's comic style, each line counting up in turn, skippable:

1. Level name, chapter, and "Complete".
2. Time, with par and personal best.
3. Rank, with the five parts as bars and one tip for the weakest.
4. Enemies defeated and objects destroyed.
5. Keystone shard: found, already held, or missed (with a hint of where: "behind a wall", "off the chase line").
6. Optional objectives and secrets.
7. Credits earned, itemised, then the new balance.
8. New unlocks: next level, chapter, weapon assembly ready, achievements.
9. Buttons: Next level, Replay, Chapter, Shop.
