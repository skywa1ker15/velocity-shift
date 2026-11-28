# Level authoring

A level is one file in `src/levels/data/` exporting `build(): LevelData`, plus one entry in
`src/levels/registry.ts`. No engine code changes.

## Conventions

- Metres, Y up. Courses head **+Z** (spawn yaw `Math.PI`); "left" is +X, "right" is −X.
- `plat(x, yTop, z, width, depth)` takes the height of the **walkable top**.
- `wall(x, yBottom, z, thickness, height, length)` creates a wall-runnable slab. Start walls on
  the take-off deck (alongside the last few metres of it) so there is no exposed leading face.
- `ramp(a, b, width)` joins two top-centre points with a sloped slab (≤ 50° is walkable).
- Keep each runnable wall a single box: the "same wall" rule is per collider.

## Reach table (from a sprint)

| Move | Gap | Up |
|---|---|---|
| jump | ≤ 4.5 m comfortable, 6.3 m max | 1.45 m (2.5 m with a ledge catch) |
| double jump | ≤ 8.5 m comfortable, 10.7 m max | 2.7 m |
| jump + dash | ≈ 11 m | — |
| double jump + dash | ≈ 16 m | — |
| wall-run + kick-off | wall ≈ 15 m, landing ≈ 6 m beyond | +1 to +2 m |
| slide under | clearance 1.05 m | — |
| vault | — | obstacle 0.4–1.3 m |

## Builder cheat sheet (`LevelBuilder`)

```ts
const b = new LevelBuilder();
b.spawnCheckpoint(0, 0, -4);
b.plat(0, 0, 2, 14, 20);                       // deck
b.wall(-3, -1, 143, 0.8, 8, 21);               // lit wall
b.ramp([0, 3.6, 271], [0, -4.4, 295], 8);      // slide chute
b.checkpoint(0, 1.2, 75);                      // gate + beacon (order = route order)
b.finish(0, -2.4, 408);
b.collectible('a1', 0, 5.9, 111);              // exactly three per level
b.shortcut('aw-hidden', [0, 6, 110], [4, 3, 13], true);   // true = the hidden route
b.prompt([0, 1.5, 38], [7, 4, 7], 'jump', 'Jump the gap');
b.trigger([0, -2, 298], [8, 6, 4], 'door');    // fires an event once per life
b.entity({ type: 'mover', s: [5, 1, 4.5], path: [[0, 1.5, 143], [0, 2.5, 143]], speed: 0.7, pause: 0.4 });
b.entity({ type: 'collapse', p: [0, -4.7, 326], s: [6, 0.6, 5.8], delay: 0.9 });
b.entity({ type: 'blink', p: [0, -21, 279], s: [6, 1, 6], onTime: 1.7, offTime: 1.1, phase: 0.8 });
b.entity({ type: 'hazard', p: [0, -10.15, 131], s: [9, 0.5, 0.35] });
b.entity({ type: 'boost', p: [0, -9.4, 45], s: [6, 1.2, 4], dir: [0, 0, 1], add: 5, min: 21 });
b.entity({ type: 'jumppad', p: [0, 21.6, 310], s: [4, 1.2, 4], v: [0, 22, 5] });
b.entity({ type: 'gravity', p: [0, 42, 194], s: [18, 50, 76], scale: 0.35 });
b.entity({ type: 'rotator', p: [0, 14.5, 105], axis: [0, 1, 0], speed: 0.3, parts: [...] });
b.gate(...); b.column(...); b.monolith(...); b.ring(...); b.shard(...); b.strip(...);  // scenery
b.bot([0, 0, 6], [0, 0, 41.2, 'j', 0.8], ...);  // reference line for the test bot
return b.data;
```

Entity types: `mover` (moving/rising platforms, doors with `mode: 'once'` + `on`, shutters,
crushers with `lethal` + `telegraph` (rest at `path[0]` for `rest` s, warn before dropping), sweeping beams with `lethal` + `ghost`), `rotator`, `collapse`, `blink`,
`hazard`, `boost`, `jumppad`, `gravity`. All timing runs on the level clock, so it is identical on
every run.

## Fairness rules (enforced by tests where possible)

- Anything that drops or kills telegraphs for ≥ 0.75 s (`collapse.delay`, blink warning).
- A first-time player must be able to see a hazard before it can kill them.
- No soft-locks: collapsed pieces rebuild after a few seconds, and respawning restores them.
- Checkpoints sit *before* a challenge, in route order, no more than ~85 m apart.
- One obvious main line, at least one faster line, and one hidden route with a visible hint.

## The reference line (bot)

`b.bot(...)` lists waypoints for the autopilot in `src/gameplay/Bot.ts`. It plays the level with
ordinary inputs; `tests/sim/levels.test.ts` requires it to finish every level without dying.
Actions at a waypoint: `j` jump · `jj` jump + double jump at the apex · `d` dash · `s` / `u` start /
stop sliding · `wj` wall jump · `w` wait for ground under the next point (`w2`: the one after).
Combine with `+` (`jj+d`). The fifth value is the arrival radius.

Because the simulation is deterministic, timed hazards can be tuned (their `phase`) so the
reference line passes on the first attempt; the test then guards that line against regressions.

## Dynamic world (Phase G)

Four entity types build moving, turning, collapsing and gravity-bending sequences. They are all
deterministic on the level clock and all replay from the start on respawn.

```ts
// a structure: one rigid kinematic body; pivot at p; a motion program of steps
b.entity({ type: 'structure', id: 'hall', on: 'hall', p: [0, 3, 74], warn: 0.9,
  steps: [{ t: 2.4, rot: [0, 0, 1, 90] }],          // rot: world axis + degrees; move: [dx,dy,dz]
  parts: [{ p: [0, -3.5, 0], s: [6, 1, 52] }, ...] }); // ease: 'smooth' | 'linear' | 'in' | 'out'
// add `fall: 2` to drop it away after the program (its collision is removed after 2 s)

// gravity fields (highest priority wins where they overlap)
b.entity({ type: 'field', mode: 'dir', dir: [1, 0, 0], p, s });           // sideways / reverse / diagonal
b.entity({ type: 'field', mode: 'dir', dir: [0, -1, 0], scale: 0.4, p, s }); // low (0 = weightless)
b.entity({ type: 'field', mode: 'well', center: [0, 5, 40], p, s });      // pulls toward a point
b.entity({ type: 'field', mode: 'spin', dir: [0, -1, 0], axis: [0, 0, 1], speed: 0.5, p, s });
b.entity({ type: 'field', mode: 'structure', link: 'hall', p: [0, 0, 0], s: [6, 7, 52] }); // follows the hall's floor

// launches
b.entity({ type: 'impulse', p, s, dir: [0, 1, 1], add: 4, min: 22 });     // ring / slingshot, works airborne
b.entity({ type: 'jumppad', p, s, v: [0, 8, 0], spring: 0.9 });            // spring floor: bounce grows with impact
```

Rules that keep it fair and stable:

- Anything that moves under the player or falls telegraphs for at least 0.75 s (`warn`).
- Gravity turns are eased and rate-limited (≈0.4 s for 90°, ≈0.7 s for 180°). Gravity itself
  acts along the true field at once; only the frame and camera ease.
- Put bot waypoints inside a turning structure **on its rotation axis**: those points do not move.
- Collapse timings: make each section fall behind a 7 m/s runner, not only a sprinter.
- Checkpoints before every set-piece, lined up with what follows (respawn and run straight).
- A level whose gravity can point anywhere should set `bounds` (falling up is also out).

## Progression tools (Levels 3–9)

```ts
import { arc, ceilingAt, faceAt, floorAt, type Lane } from '../profile';
import { tube } from '../tubes';
const L: Lane = [-3, 3];
// pitch: a floor that curls up into a 6 m face and over the top (angles: see profile.ts)
floorAt(b, L, 0, 260, 270);
arc(b, L, 5, 270, 5, 0, 90, 'inside'); // floor → wall
faceAt(b, L, 275, 5, 11, -1); // run up it
arc(b, L, 11, 280, 5, -90, -180, 'outside'); // over the crest (R ≥ v²/g ≈ 5 m)
// roll: a square tube whose own gravity keeps you on its floor face as it turns
tube(b, baseY, 'fold', 272.5, 322.5, { steps: [{ t: 1.6, rot: [0, 0, 1, 90] }] });
// destructible architecture: break it (sword or body) to fire an event; always pair with a trigger
b.breakable('column', 0, y, z, { scale: 1.4, fires: 'tower' });
b.trigger([0, y + 1.5, zEdge], [6, 4, 4], 'tower'); // in front of whatever it opens: no soft-lock
// fields can draw nothing when the surface already shows the way
b.entity({ type: 'field', mode: 'pipe', center, axis: [1, 0, 0], inward: false, quiet: true, p, s });
```

Rules learned the hard way:

- **Start fields at the deck's edge.** A walker stepping off must be caught at once, not after 2 m of ordinary gravity.
- **Reverse gravity over a collapsible ceiling must reach far above it.** Falling up through a broken panel has to be a fall into the sky; otherwise the player hovers forever at the field's edge.
- **Keep fast full rolls slow and steady.** About 1.3 rad/s at a constant rate (`ease: 'linear'`) works; split a 360° roll into halves.
- **Keep lanes centred on where the player naturally runs.**
- **Give a crossing's gravity-flip point margin for a tapped jump.**
- **Bump `meta.layout` whenever you rebuild a course,** so stale bests and ghosts reset.

## Hidden routes are tested

`tests/sim/hidden-routes.test.ts` holds a second bot line per course that takes the hidden route.
It must reach the hidden zone and pick up that route's shard. The usual way onto a beam above the
lane is a wall-run, a kick-off, then a double jump (a kick-off alone gains only 1–2 m).

## Workflow

1. Lay out decks and walls with the reach table; add the bot line.
2. `npm test -- levels` until the bot finishes cleanly.
3. Add scenery, prompts, collectibles, the hidden route and its hint.
4. Set medal times in the registry: gold just above the bot's time, the hidden tier ~12 % below
   it, silver ×1.4, bronze ×2 (the test checks that a clean bot run earns exactly gold).
5. Play it.

## Evolve tools

- Evolve collectibles are not authored per course: `npm run gen:slots` records slots along the autopilot reference line into `src/evolution/slots/<level>.json`, and `placeCollectibles(slots, seed)` places them at run start. Re-run it and commit the JSON whenever geometry or the reference line changes (a test checks freshness).
- For hand-placed items (the Training gym) use `LevelData.evoItems` with `evoItem()` from the builder.
- Courses must still keep exactly 3 collectibles of the old kind, checkpoint spacing under 85 m and a hidden route; the reference bot's base-simulation times (no upgrades) set the medals.

## The slashable world

- `src/gameplay/slashables.ts` places Prisms, Lanterns, Blooms, Spindle gates, Sentinels and Seals from a course's reference line (its slot file). The seed is the course seed, so the layout is fixed per course, the same on every run and for the reference bot.
- The game and the tests load courses through `withSlashables(build(), slots, seed)`. In tests, use `loadCourse` from `tests/sim/course.ts`.
- Hand-authored courses (any course with `evoItems`, i.e. Training) are skipped. Place objects there with `b.breakable(kind, …)`, and give Spindles a shared `gate` number.
- Floating kinds (panel, sign, lantern, prism, seal) get no floor by default.
- `tests/sim/breakables.test.ts` holds every object, including the spawned ones, to the placement rules.
- Slots are recorded from the raw course, so adding slashables never makes slot files stale. Adding hand-placed breakables does, so run `npm run gen:slots`.

## Sections and the Difficulty Director (Phase 3)

Every course continues past its original act with a `Course` from `src/levels/sections.ts`:

```ts
const ext = new Course(b, [x, y, zStart], { id: 'awa', level: 1, base?, alt? });
ext.runway(); ext.hurdles(4); ext.gaps(5); ext.drawbridge(); …
const { finishZ } = ext.finale();
ext.finish(finishZ);
// … after the course's own bot line:
b.bot(...ext.bot);
```

- Each section lays its geometry in the course's materials, a checkpoint (20–85 m apart; a long hurdle set gets a second one) and its own reference line.
- Library: `runway`, `hurdles` (with a glass bypass), `gaps`, `collapseRun`, `wallChain`, `doubleGap`, `stairs`, `chute`, `drawbridge` (a telegraphed event, or cut a chain), `laserGate` (a timed curtain, or cut its conduit), `climbOver` (level 7 on), `roll` (level 3 on; `roll(-1, 180)` for the later two-axis turns) and `finale`.
- Keep the established order: levels 1–2 use fundamentals only, rolls start at level 3, left/right and half turns at 6, up/down climbs at 7, and later courses combine them.
- Sections that vary register an **encounter** (`data.encounters`: id, start, max tier, the dimensions it reads, `intense` for set pieces). Their variants are ordinary entities and breakables tagged `enc` + `tiers: [min, max]`; the Director makes exactly one tier's variants exist when the runner comes within 110 m.
- Rules for variants (tested): a higher tier may only add things the line already clears (a laser inside a jump arc or a slide), narrower or crumbling footing on the same line, faster telegraphed cycles (never under the telegraph time) or more to cut. It never needs an ability the runner might not have.
- Mechanisms raise level events: a breakable's `fires: 'name'`, a trigger, and an entity's `on:` (start) or `off:` (switch off for the attempt, restored on respawn). A mover with `visible: false` is an invisible wall (the glass seal).
- `tests/sim/phase3.test.ts` builds every section on its own and runs its line at tier 0 and tier 2, and runs every full course at tier 2; `levels.test.ts` runs the natural (Director-chosen) line.
- After any geometry change: `npm run gen:slots`, then re-measure the reference time (base simulation) and set medals (gold just above it, platinum ×0.86, silver ×1.33, bronze ×1.9) and bump the course's `layout` so old bests reset.

### Turns (Phase 5)

- Sections are still written "unrolled", heading +Z. `ext.turn(1)` (left) / `ext.turn(-1)` (right) / `ext.sBend(dir)` insert a quarter turn (radius 22–40 m); when `ext.finish()` runs, everything the course built is mapped onto the real, turning path (`src/levels/bend.ts`). Nothing in a section needs to know which way it ends up facing.
- Axis-aligned volumes (checkpoints, triggers, movers, collapse tiles, hazards without rotation) must sit on straights; the mapper throws if one lands inside a turn. Solids and decor may sit anywhere.
- The mapper records each turn in `data.turns`; the simulation uses it to turn the view with the path, and the camera banks.
- Nothing may assume "forward is +Z": use distances, the reference line, or the Director's `reached` order.
- More sections: `breakWall` (a tunnel sealed by a slashable `wall`), `pillarHall`, `splitRoute`. `ext.power(kind)` places a timed power-up (Evolve) 5 m on from the cursor.
- `tests/sim/phase5.test.ts` covers the map, turns by hand and by the bot, the wall, every power-up, and each full course (turn count, 180–230 s, gold on the reference run, no cut needed).

## The composed world (world variety)

Every course except Training is dressed at load by `composeWorld()` (`src/levels/world/compose.ts`).
It is called from `withSlashables`, after the slashable world, from the course's slot file. It adds only
decoration and non-colliding destructible props, so it never changes how a course plays, its
reference time, medals or slot files.

- **Districts** (`districts.ts`): ten kinds of place (city, rooftops, foundry, floating fragments,
  colonnade, canyon, open space, scaffold, ruins, engine room). Each has a kit of structures, a density
  range, stretch lengths, a way of using the sides, and one feature over or across the line. A
  threshold gate marks each change.
- **Identity** (`identity.ts`): each course's weighted district mix, landmarks, props, density,
  rhythm and set-piece rate. To make a course feel different, change its identity, not the composer.
- **Landmarks** (`landmarks.ts`): big one-off structures, a few per course, never repeated within it.
- **Props** (`props.ts`): archetypes made from existing breakable kinds, each a group with a
  behaviour (collapse, topple, shatter, scatter, swing, split, burst). `cascade.ts` runs the group when
  one member breaks.
- **Controlled randomness** (`pool.ts`): `VarietyPool` never repeats a pick straight away and
  penalises recent picks and repeated pairs. Everything is seeded by the course id and seed.
- **Keep-out** (`space.ts`): dressing never stands within 3.4 m of the line, within 4.6 m over any floor,
  inside anything that moves or kills, or round checkpoints and the finish. A structure is kept whole
  or dropped whole. Props follow the slashable-world rules and stay clear of the line's body.

`tests/sim/levels-world.test.ts` checks variety, identity, clearance, budgets and the behaviours
on every course.
