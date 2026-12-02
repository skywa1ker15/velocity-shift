/**
 * Chapters 4 to 6 (Glass Wilds, The Still, First Line): generated runs, built the way the Trials
 * are: a long line of sections drawn from a seeded deck, so every zone is different and the world
 * keeps changing under the runner. Each chapter has five levels of four zones; each zone has its
 * own look (the theme changes as you run on), a fight, and the run's dynamic pieces:
 *
 *  - flip tunnels: gravity turns over and the runner runs along the ceiling, then drops back;
 *  - float gaps: a gap too wide to jump, crossed in a low-gravity field;
 *  - toppling towers: a tower falls across a gap as the runner comes, and becomes the bridge;
 *  - conveyor belts, brass rails, vents, presses, crumbling floors, wall runs and slides.
 *
 * The fifth level of each chapter ends on the chapter's boss (the phase boss of 3-10 under its own
 * name and colours: The Chorus, Warden-Prime, The Curator), played over three zones.
 * Deterministic: a level is generated from its id, the same every time.
 */
import type { ChapterId, EnemyKind, ZoneEntry } from '../../campaign/contract';
import { levelId } from '../../campaign/contract';
import { LEVELS_PER_CHAPTER } from '../../campaign/levels';
import { GENERATED_PAR } from '../../campaign/runtime/par';
import { arena } from '../kit/arena';
import { belt, press, rail } from '../kit/ember';
import { LATE_ENVS } from '../../environment/presets-late';
import { flight, lane } from '../kit/joins';
import type { Zone } from '../kit/zone';
import type { LevelData } from '../types';
import { done, lift, open } from './c3-common';
import { anvilSpawn, cutPoint, forgePit, FORGE_X } from './c3-10/forge';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type R = () => number;
const pick = <T>(r: R, a: readonly T[]): T => a[Math.floor(r() * a.length)];

/** Each chapter's enemies, boss and zone names (its looks: environment/presets-late.ts). */
const THEME: Record<
  4 | 5 | 6,
  { enemies: EnemyKind[]; boss: 'chorus' | 'prime' | 'curator'; names: string[] }
> = {
  4: {
    enemies: ['skimmer', 'lancer', 'stalker', 'skitter', 'bulwark'],
    boss: 'chorus',
    names: [
      'Crystal Shelf',
      'Singing Span',
      'Leaf Bridges',
      'Root Hollow',
      'Storm Plain',
      'Shatter Steps',
      'Light Shaft',
      'Glass Shore',
    ],
  },
  5: {
    enemies: ['stalker', 'bulwark', 'mason', 'lancer', 'forgehand'],
    boss: 'prime',
    names: [
      'White Margin',
      'Hung Plate',
      'Catalogue Hall',
      'Frame Edge',
      'Negative Room',
      'Varnish Run',
      'Index Stairs',
      'Conservation Wing',
    ],
  },
  6: {
    enemies: ['stalker', 'skimmer', 'forgehand', 'mason', 'lancer', 'tinker', 'turret'],
    boss: 'curator',
    names: [
      'Frayed Edge',
      'Drifting Halcyon',
      'Torn Maren',
      'Cold Forge',
      'Broken Wilds',
      'The Seam',
      'Zero Plate',
      'Weave Line',
    ],
  },
};
const FLYERS = new Set<EnemyKind>(['skimmer']);
const HEAVY = new Set<EnemyKind>(['mason', 'forgehand', 'bulwark']);

// ----- the dynamic sections ---------------------------------------------------------------------
/** Gravity turns over: up onto the ceiling of a long tunnel, along it, and down again at the end. */
function flipTunnel(zn: Zone) {
  const b = zn.b,
    x = zn.x,
    y = zn.y,
    z0 = zn.z;
  const L = 34,
    H = 7;
  b.plat(x, y, z0 + L / 2, 9, L, { mat: 'dark' });
  b.solid({ p: [x, y + H + 0.5, z0 + L / 2], s: [9, 1, L], mat: 'base', wallrun: true } as never);
  for (const sx of [-1, 1])
    b.decor('box', [x + sx * 4.4, y + H / 2, z0 + L / 2], [0.3, H, L], 'alt', { glow: 0.15 });
  b.entity({
    type: 'field',
    id: zn.uid('flip'),
    p: [x, y + H / 2, z0 + L / 2],
    s: [9, H, L - 12],
    mode: 'dir',
    dir: [0, 1, 0],
    scale: 1,
  } as never);
  (b.data.comics ??= []).push({ p: [x, y + 1.5, z0 + 6], s: [9, 3, 2], word: 'UPSIDE DOWN!' });
  zn.checkpoint(z0 + 2);
  zn.pt(0, 0, z0 + 4);
  zn.pt(0, 0, z0 + L - 2);
  zn.z = z0 + L;
}

/** A gap too wide to jump, crossed in a low-gravity field (a slow, high float). */
function floatGap(zn: Zone) {
  const b = zn.b,
    x = zn.x,
    y = zn.y,
    z0 = zn.z;
  const gap = 9;
  b.plat(x, y, z0 + 5, 9, 10, { mat: 'base' });
  b.plat(x, y, z0 + 10 + gap + 6, 9, 12, { mat: 'base' });
  b.entity({
    type: 'gravity',
    id: zn.uid('float'),
    p: [x, y + 5, z0 + 10 + gap / 2],
    s: [12, 12, gap + 14],
    scale: 0.35,
  } as never);
  b.decor('ring', [x, y + 4, z0 + 10 + gap / 2], [7, 7, 0.4], 'accent', { glow: 0.8 });
  (b.data.comics ??= []).push({ p: [x, y + 1.5, z0 + 6], s: [9, 3, 2], word: 'FLOAT!' });
  zn.pt(0, 0, z0 + 8.6, 'j');
  zn.pt(0, 0, z0 + 10 + gap + 4, undefined, 1.4);
  zn.pt(0, 0, z0 + 10 + gap + 10);
  zn.z = z0 + 10 + gap + 12;
}

/** A tower that topples across a gap as the runner comes, and lies there as the bridge. */
function topple(zn: Zone) {
  const b = zn.b,
    x = zn.x,
    y = zn.y,
    z0 = zn.z;
  const gap = 14,
    ev = zn.uid('topple');
  b.plat(x, y, z0 + 7, 10, 14, { mat: 'base' });
  b.plat(x, y, z0 + 14 + gap + 6, 10, 12, { mat: 'base' });
  b.entity({
    type: 'structure',
    id: ev,
    on: ev,
    p: [x, y - 2, z0 + 14],
    warn: 0.75,
    steps: [{ t: 1.0, rot: [1, 0, 0, 90], ease: 'in' }],
    parts: [
      { p: [0, (gap + 2) / 2, 0], s: [4, gap + 2, 4] },
      { p: [0, gap + 2.3, 0], s: [4.2, 0.6, 4.2], mat: 'accent' },
    ],
  } as never);
  b.plat(x, y - 3, z0 + 14, 6, 6, { mat: 'dark' });
  b.trigger([x, y + 1.5, z0 + 2], [10, 3, 3], ev);
  (b.data.comics ??= []).push({ p: [x, y + 1.5, z0 + 9], s: [10, 3, 2], word: 'TIMBER!' });
  zn.checkpoint(z0 + 3);
  zn.pt(0, 0, z0 + 6);
  zn.pt(0, 0, z0 + 12, 'w');
  zn.pt(0, 0, z0 + 14 + gap + 4);
  zn.z = z0 + 14 + gap + 12;
}

function pressRow(zn: Zone) {
  const b = zn.b,
    x = zn.x,
    y = zn.y,
    z0 = zn.z;
  b.plat(x, y, z0 + 15, 8, 30, { mat: 'base' });
  zn.checkpoint(z0 + 3);
  press(zn, x, y, z0 + 12, { w: 7, rest: 2.2 });
  press(zn, x, y, z0 + 22, { w: 7, rest: 2.2, phase: 0.5 });
  zn.pt(0, 0, z0 + 5, 'g');
  zn.pt(0, 0, z0 + 16);
  zn.pt(0, 0, z0 + 17, 'g');
  zn.pt(0, 0, z0 + 28);
  zn.z = z0 + 30;
}

/**
 * Two ways through (overhaul phase 4): the run forks round a gulf and meets again. The left fork
 * is a row of jumps across stepping stones; the right a narrow walkway along a wall to run. The
 * autopilot takes the walkway; both reach the same landing.
 */
function split(zn: Zone, r: R) {
  const b = zn.b,
    x = zn.x,
    y = zn.y,
    z0 = zn.z;
  const L = 30,
    off = 7;
  b.plat(x, y, z0 + 4, 22, 8, { mat: 'base' });
  zn.checkpoint(z0 + 2);
  // the left fork: stones over the gulf
  const stones = 3 + Math.floor(r() * 2);
  const gap = 2.6 + r() * 0.6;
  const each = (L - (stones - 1) * gap) / stones;
  for (let k = 0; k < stones; k++) {
    const zc = z0 + 8 + each / 2 + k * (each + gap);
    b.plat(x - off, y, zc, 5, each, { mat: k % 2 ? 'alt' : 'base' });
  }
  // the right fork: a narrow walkway hugging a wall (wall-runnable), lit along its edge
  b.plat(x + off, y, z0 + 8 + L / 2, 3, L, { mat: 'dark' });
  b.solid({ p: [x + off + 3.2, y + 3, z0 + 8 + L / 2], s: [0.8, 6, L], mat: 'alt', wallrun: true } as never);
  b.decor('box', [x + off - 1.6, y + 0.05, z0 + 8 + L / 2], [0.12, 0.06, L - 1], 'accent', { glow: 1 });
  // the gulf between them, and a sign at the fork
  b.decor('box', [x, y + 3.4, z0 + 7], [2, 0.5, 0.3], 'accent', { glow: 0.8 });
  (b.data.comics ??= []).push({ p: [x, y + 1.5, z0 + 5], s: [10, 3, 2], word: 'PICK A SIDE!' });
  // they meet again
  b.plat(x, y, z0 + 8 + L + 6, 22, 12, { mat: 'base' });
  // (the autopilot takes the walkway: the stones are the player's faster, riskier line)
  zn.pt(off, 0, z0 + 7, undefined, 1.2);
  zn.pt(off, 0, z0 + 8 + L / 2, undefined, 1.2);
  zn.pt(off, 0, z0 + 8 + L + 3, undefined, 1.2);
  zn.pt(0, 0, z0 + 8 + L + 9, undefined, 1.4);
  zn.z = z0 + 8 + L + 12;
}

/**
 * A tunnel (overhaul phase 4): a roofed run through the rock or the walls, lit by strips, with
 * pillars to weave round and breakable screens across it to smash through.
 */
function tunnel(zn: Zone, r: R) {
  const b = zn.b,
    x = zn.x,
    y = zn.y,
    z0 = zn.z;
  const L = 36 + Math.floor(r() * 10),
    W = 9,
    H = 5.2;
  b.plat(x, y, z0 + L / 2, W, L, { mat: 'dark' });
  b.solid({ p: [x, y + H + 0.5, z0 + L / 2], s: [W + 2, 1, L], mat: 'base' } as never);
  for (const sx of [-1, 1]) {
    b.solid({ p: [x + sx * (W / 2 + 0.4), y + H / 2, z0 + L / 2], s: [0.8, H, L], mat: 'alt' } as never);
    b.decor('box', [x + sx * (W / 2 - 0.1), y + H - 0.4, z0 + L / 2], [0.12, 0.1, L - 2], 'accent', {
      glow: 1,
    });
  }
  // pillars, off the centre line in turn, and screens to smash
  for (let k = 1; k * 9 < L - 6; k++) {
    const zc = z0 + k * 9;
    b.solid({ p: [x + (k % 2 ? -2.4 : 2.4), y + H / 2, zc], s: [1.2, H, 1.2], mat: 'base' } as never);
    if (k % 2 === 0) b.breakable('glass', x + (k % 4 ? 1.2 : -1.2), y, zc + 3, { yaw: 0 } as never);
  }
  (b.data.comics ??= []).push({ p: [x, y + 1.5, z0 + 3], s: [9, 3, 2], word: 'IN THE DARK!' });
  zn.checkpoint(z0 + 2);
  for (let k = 1; k * 9 < L - 6; k++) zn.pt(k % 2 ? 1.6 : -1.6, 0, z0 + k * 9, undefined, 1.4);
  zn.pt(0, 0, z0 + L - 2);
  zn.z = z0 + L;
}

/** A section: its weight in each chapter's deck (4, 5, 6), and whether it is one of the hard ones. */
type Section = { w: [number, number, number]; hard: boolean; build: (zn: Zone, r: R) => void };
/**
 * Each chapter's deck (overhaul phase 4). The Glass Wilds float, climb and fork across a canyon;
 * the Gallery's halls are presses, belts, tunnels and collapsing floors; the Tear throws
 * everything, upside down and drifting. Hard sections weigh less in a chapter's first level and
 * more in its last (the difficulty curve).
 */
const DECK: Section[] = [
  { w: [3, 2, 2], hard: false, build: (zn, r) => zn.course.gaps(2 + Math.floor(r() * 2), 3.0 + r() * 0.4) },
  { w: [2, 2, 1], hard: false, build: (zn) => zn.course.stairs(3, 0.8) },
  { w: [1, 3, 2], hard: true, build: (zn) => zn.course.collapseRun(4) },
  { w: [2, 1, 2], hard: true, build: (zn) => zn.course.wallChain() },
  { w: [2, 0, 1], hard: false, build: (zn) => zn.course.chute(4, 20) },
  {
    w: [2, 1, 1],
    hard: false,
    // (a run-off after the vent: the runner leaves it fast and high, too fast to meet a jump at once)
    build: (zn) => {
      lift(zn, 6);
      lane(zn, 12, 10);
    },
  },
  { w: [0, 2, 1], hard: false, build: (zn) => belt(zn, 30) },
  { w: [2, 1, 2], hard: true, build: (zn, r) => rail(zn, 26 + Math.floor(r() * 8), { drop: 1 }) },
  { w: [0, 3, 1], hard: true, build: (zn) => pressRow(zn) },
  { w: [1, 1, 3], hard: true, build: (zn) => flipTunnel(zn) },
  { w: [3, 0, 2], hard: false, build: (zn) => floatGap(zn) },
  { w: [2, 1, 2], hard: false, build: (zn) => topple(zn) },
  { w: [3, 2, 2], hard: true, build: (zn, r) => split(zn, r) },
  { w: [0, 3, 1], hard: false, build: (zn, r) => tunnel(zn, r) },
];
function draw(r: R, chapter: 4 | 5 | 6, level: number) {
  const c = chapter - 4;
  // level 1: hard sections at half weight; level 5: at one and a half
  const hard = 0.5 + 0.25 * (Math.min(5, level) - 1);
  const weight = (d: Section) => d.w[c] * (d.hard ? hard : 1);
  let t = r() * DECK.reduce((n, d) => n + weight(d), 0);
  for (const d of DECK) if ((t -= weight(d)) <= 0) return d.build;
  return DECK[0].build;
}

// ----- a run zone -------------------------------------------------------------------------------
function runZone(o: {
  id: string;
  seed: number;
  chapter: 4 | 5 | 6;
  level: number;
  zone: number;
  last: boolean;
  levelId: string;
}): LevelData {
  const r = rng(o.seed);
  const th = THEME[o.chapter];
  const zn = open(o.id, o.seed);
  const b = zn.b;
  zn.comms({
    id: `${o.id}-start`,
    who: 'dess',
    on: 'zone:start',
    text: pick(r, [
      'The ground here keeps changing. Keep moving and it cannot catch you.',
      'Gravity is negotiable past this point. Trust your feet.',
      'I am reading three worlds on top of each other. Run the one you see.',
      'Something ahead is moving the whole street. Go with it.',
    ]),
  });
  if (o.zone === 0) {
    zn.goal({
      id: `${o.levelId}-clean`,
      kind: 'level',
      rule: 'no-falls',
      optional: true,
      label: 'Finish the run without a fall',
    });
    zn.goal({
      id: `${o.levelId}-fast`,
      kind: 'level',
      rule: 'under',
      seconds: GENERATED_PAR[o.levelId] ?? 300,
      optional: true,
      label: 'Beat the par time',
    });
  }
  const n = 6 + Math.min(4, o.level);
  let sinceCp = 0;
  // overhaul phase 4: a checkpoint lane every two sections, or sooner when the run since the last
  // one is long (checkpoints stay well within 95 m of each other)
  let cpZ = zn.z;
  for (let i = 0; i < n; i++) {
    draw(r, o.chapter, o.level)(zn, r);
    // (overhaul phase 4: chutes and drops never take the run down near the ground, where the void
    // takes the runner: a flight of steps back up)
    if (zn.y - zn.ground < 10) flight(zn, 4.2, 10);
    if (++sinceCp >= 2 || zn.z - cpZ > 30) {
      lane(zn, 6, 10, { cp: true });
      sinceCp = 0;
      cpZ = zn.z;
    }
    // the shard: once a level, off the line on the second zone
    if (o.zone === 1 && i === 2) {
      const z0 = zn.z,
        x = zn.x,
        y = zn.y;
      b.plat(x, y, z0 + 8, 10, 16, { mat: 'dark' });
      // (a ledge a hop up, wide and deep enough to land on at full speed)
      const sx = x + 8.5;
      b.plat(sx, y + 1.0, z0 + 8, 6, 9, { mat: 'alt' });
      // (the shard at the far end of the ledge: the runner lands, runs through it, drops back)
      zn.shard(sx, y + 2.0, z0 + 10.5);
      zn.detour(
        [x + 3, y, z0 + 5, 'j', 0.8],
        [sx - 1, y + 1.0, z0 + 7.5, undefined, 1.0],
        [sx, y + 1.0, z0 + 10.5, undefined, 0.6],
        [x + 2, y, z0 + 13.5, undefined, 1.2],
      );
      zn.pt(0, 0, z0 + 14);
      zn.z = z0 + 16;
    }
    // the fight: one an zone, two thirds of the way along
    if (i === Math.floor(n * 0.66)) {
      const fight = `${o.id}-fight`;
      // the difficulty curve (overhaul phase 4): the heavy kinds (Masons, Forgehands, Bulwarks)
      // join from a chapter's third level on; a fight grows by one enemy a level, two to four
      const pool = o.level >= 3 ? th.enemies : th.enemies.filter((k) => !HEAVY.has(k));
      // (overhaul phase 7: at most four: five at once, two of them heavy, was more than a player
      // could take on standard at the end of chapters 5 and 6)
      const count = 1 + Math.min(3, o.level);
      const light = th.enemies.filter((k) => !HEAVY.has(k));
      let heavies = 0;
      const spawns = Array.from({ length: count }, (_, k) => {
        let kind = pool[(k + o.zone + o.level) % pool.length];
        // no more heavy enemies in a fight than the level's place in the chapter allows (one at
        // the third level, two at the fourth and fifth)
        if (HEAVY.has(kind) && ++heavies > o.level - 2) kind = light[k % light.length];
        return {
          kind,
          x: (k % 3) * 6 - 6,
          z: 6 + Math.floor(k / 3) * 5,
          ...(k === 0 && o.level >= 4 ? { hardElite: true } : {}),
        };
      });
      // (a run-in before every arena, so its trigger never reaches back over a press or a gap)
      lane(zn, 10, 10);
      const a = arena(zn, {
        fight,
        w: 26,
        d: 30,
        wallH: 1.4,
        floorMat: 'base',
        exitGate: `goal:${fight}`,
        cover: [
          { x: -6, z: -2, w: 2, d: 3, h: 1.8, mat: 'dark' },
          { x: 6, z: 4, w: 2, d: 3, h: 1.8, mat: 'dark' },
        ],
        // (and four come in two waves of two, the heavy kinds shared out between them)
        waves:
          spawns.length >= 4
            ? [
                { spawns: spawns.filter((_, k) => k % 2 === 0) as never },
                { spawns: spawns.filter((_, k) => k % 2 === 1) as never },
              ]
            : [{ spawns: spawns as never }],
        line: [
          [-3, -11],
          [4, 1, undefined, 1.4],
          [0, 13, undefined, 1.4],
        ],
      });
      if (spawns.some((s) => FLYERS.has(s.kind)))
        a.fight.air = [
          [a.x - 12, a.y + 2.6, a.z - 14],
          [a.x + 12, a.y + 10, a.z + 14],
        ];
      zn.goal({ id: fight, kind: 'clear', fight, label: 'Clear the way' });
      lane(zn, 8, 26, { cp: true });
      sinceCp = 0;
    }
  }
  if (o.last) {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 9, 14, 18, { mat: 'base' });
    zn.checkpoint(z0 + 3);
    zn.goal({
      id: `${o.id}-end`,
      kind: 'reach',
      p: [x, y + 1.5, z0 + 12],
      s: [12, 3, 3],
      label: 'Reach the end of the run',
    });
    zn.pt(0, 0, z0 + 15);
    zn.z = z0 + 18;
  }
  lane(zn, 8, 8);
  fillCheckpoints(zn);
  return done(zn);
}

/**
 * Overhaul phase 4: no stretch of the line goes more than 70 m without a checkpoint (the level
 * suite allows 95 m straight-line). Where one does, a checkpoint is added at a calm point of the
 * line (no jump, wall-run or wait at it or just after it).
 */
function fillCheckpoints(zn: Zone) {
  const d = zn.b.data;
  // the line as built (tuples, or points from the section library), unrolled
  const pts = zn.course.bot.map((q) =>
    Array.isArray(q) ? { p: [q[0], q[1], q[2]], act: q[3] as string | undefined } : { p: q.p, act: q.act },
  );
  const near = (p: readonly number[]) =>
    d.checkpoints.some((c) => Math.hypot(c.p[0] - p[0], c.p[2] - p[2]) < 6);
  let since = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1].p,
      p = pts[i].p;
    since += Math.hypot(p[0] - a[0], p[2] - a[2]);
    if (near(p)) since = 0;
    else if (since > 55 && !pts[i].act && !pts[i + 1]?.act) {
      zn.b.checkpoint(p[0], p[1], p[2], Math.PI);
      since = 0;
    }
  }
  // checkpoints in the order the line meets them (the respawn order)
  const order = (c: { p: readonly number[] }) => {
    let best = 0,
      bd = Infinity;
    pts.forEach((q, i) => {
      const dd = Math.hypot(q.p[0] - c.p[0], q.p[1] - c.p[1], q.p[2] - c.p[2]);
      if (dd < bd) {
        bd = dd;
        best = i;
      }
    });
    return best;
  };
  const [first, ...rest] = d.checkpoints;
  const ranked = rest.map((c) => ({ c, k: order(c) })).sort((x, y) => x.k - y.k);
  d.checkpoints.splice(0, d.checkpoints.length, first, ...ranked.map((r) => r.c));
}

// ----- the boss zones ---------------------------------------------------------------------------
const PHASE_EV = ['lock', 'tether', 'seal'];
function bossZone(
  id: string,
  seed: number,
  boss: 'chorus' | 'prime' | 'curator',
  phase: 0 | 1 | 2,
  final: boolean,
): LevelData {
  const zn = open(id, seed, 20);
  const b = zn.b;
  const zStart = zn.z - 20;
  const targets: { p: [number, number, number]; ev: string }[] = [];
  const nT = phase === 0 ? 3 : 2;
  for (let i = 1; i <= nT; i++) {
    // (overhaul phase 6: target platforms joined by a catwalk, not gaps: the fight is the boss,
    // and a jump taken at speed under fire overshot a gap's landings)
    if (i > 1) {
      b.plat(zn.x, zn.y, zn.z + 7, 6, 14, { mat: 'dark' });
      for (const sx of [-1, 1])
        b.decor('box', [zn.x + sx * 3.1, zn.y + 0.05, zn.z + 7], [0.15, 0.1, 13], 'accent', { glow: 0.8 });
      zn.pt(0, 0, zn.z + 13);
      zn.z += 14;
    }
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    // (wide enough to dodge on: a boss's marked floor is stepped off sideways)
    b.plat(x, y, z0 + 8, 18, 16, { mat: 'base' });
    // (overhaul phase 6: a rail along the outer edge: a blow from across the pit never throws
    // the runner off the far side; a low kerb on the pit side, open to the view)
    b.solid({ p: [x + 8.8, y + 0.57, z0 + 8], s: [0.4, 1.1, 14], mat: 'dark' } as never);
    b.decor('box', [x + 8.8, y + 1.12, z0 + 8], [0.45, 0.06, 14], 'accent', { glow: 0.8 });
    b.solid({ p: [x - 8.8, y + 0.22, z0 + 8], s: [0.4, 0.4, 14], mat: 'dark' } as never);
    // cover on the pit side: a boss's lane or wave stops at the first wall in its way, so a
    // runner can shelter behind one through a combo (overhaul phase 6)
    for (const cz of [z0 + 3.5, z0 + 13.5])
      b.solid({ p: [x - 6.6, y + 0.67, cz], s: [1.2, 1.3, 2.6], mat: 'alt' } as never);
    zn.checkpoint(z0 + 2);
    const ev = `${id}-${PHASE_EV[phase]}-${i}`;
    cutPoint(zn, x - 4, y, z0 + 9, ev, phase === 1 ? 3 : 1.6);
    targets.push({ p: [x - 4, y + 1.8, z0 + 9], ev });
    zn.at(x - 2.6, y, z0 + 7.8, 'x', 0.8);
    zn.at(x - 2.6, y, z0 + 10.4, `until:${ev}`, 0.8);
    zn.at(x + 2, y, z0 + 13, 'nx', 1.2);
    zn.at(x, y, z0 + 15, undefined, 1.2);
    zn.z = z0 + 16;
  }
  const zEnd = zn.z;
  forgePit(zn, zStart, zEnd + 10, 0);
  bossArena(zn, boss, zStart, zEnd + 10);
  // in view at the intro: level with the trigger, just ahead of it, across the pit (not mid-zone)
  const t = anvilSpawn(
    FORGE_X,
    0,
    Math.min((zStart + zEnd) / 2, zStart + 20),
    (['p1', 'p2', 'p3'] as const)[phase],
    targets,
    boss,
  );
  const fight = `${id}-boss`;
  zn.fight({
    id: fight,
    floors: [t.floor],
    trigger: { p: [0, 2, zStart + 8], s: [12, 4, 4] },
    waves: [{ spawns: [t.spawn] }],
  });
  zn.goal({ id: fight, kind: 'clear', fight, label: 'Bring it down' });
  zn.comms({
    id: `${id}-phase`,
    who: 'dess',
    on: `fight:${fight}:start`,
    text: [
      'It knows you are here. Break what holds it up.',
      'Again. It is weaker now.',
      'Last time. Finish it.',
    ][phase],
  });
  lane(zn, 10, 10, { cp: true });
  if (final) {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 9, 14, 18, { mat: 'base' });
    zn.checkpoint(z0 + 3);
    b.decor('shard', [x, y + 2.6, z0 + 12], [0.8, 1.4, 0.8], 'accent', { glow: 1 });
    zn.goal({
      id: `${id}-keystone`,
      kind: 'reach',
      p: [x, y + 1.5, z0 + 10],
      s: [10, 3, 3],
      label: 'Take the Keystone',
    });
    zn.pt(0, 0, z0 + 15);
    zn.z = z0 + 18;
    lane(zn, 8, 8);
  }
  return done(zn);
}

/**
 * Overhaul phase 6: each late boss's own stage round the pit, so the fight reads as a place built
 * for it, not the route with a pit beside it. All of it is beyond the pit (x < FORGE_X − 8) or
 * high overhead: nothing comes between the runner and the boss.
 *
 *  the Chorus's hollow   crystal spires rising out of the pit's far side, shards turning over
 *                        it, rings of light round its deck; the singing made visible
 *  Prime's gallery       a white gallery wall behind its deck, hung with frames, colonnades
 *                        either end, and the great empty final frame it guards
 *  the Curator's Tear    torn pieces of the five worlds drifting round the pit, empty frames
 *                        turning in the air, and a halo of rifts over its deck
 */
function bossArena(zn: Zone, boss: 'chorus' | 'prime' | 'curator', z0: number, z1: number) {
  const b = zn.b;
  const len = z1 - z0,
    cz = (z0 + z1) / 2;
  const far = FORGE_X - 14;
  if (boss === 'chorus') {
    for (let k = 0; k * 9 < len + 20; k++) {
      const z = z0 - 10 + k * 9,
        h = 10 + ((k * 7) % 5) * 4;
      b.decor('shard', [far - (k % 3) * 4, -4 + h / 2, z], [2.4, h, 2.4], k % 2 ? 'accent' : 'glass', {
        glow: 0.7,
        r: [0, 0, ((k % 3) - 1) * 0.18],
      });
    }
    for (let k = 0; k < 6; k++)
      b.decor(
        'shard',
        [FORGE_X + ((k % 3) - 1) * 6, 14 + (k % 2) * 4, z0 + (k + 0.5) * (len / 6)],
        [1.2, 3, 1.2],
        'glass',
        {
          glow: 0.9,
          spin: [0, 0.6 + k * 0.1, 0],
          bob: 0.8,
        },
      );
    for (let k = 0; k < 3; k++)
      b.ring(
        FORGE_X,
        0.4 + k * 0.05,
        z0 + (k + 0.5) * (len / 3),
        8 + k,
        0.25,
        [Math.PI / 2, 0, 0],
        [0, 0, 0.2 * (k % 2 ? 1 : -1)],
        'accent',
        0.9,
      );
  } else if (boss === 'prime') {
    // the gallery wall, its frames, its colonnades
    b.decor('box', [far - 4, 10, cz], [2, 28, len + 30], 'base');
    b.decor('box', [far - 2.9, 0.2, cz], [0.3, 0.4, len + 30], 'accent', { glow: 0.6 });
    for (let k = 0; k * 10 < len + 20; k++) {
      const z = z0 - 8 + k * 10,
        w = 5 + (k % 3) * 1.5,
        h = 6 + ((k + 1) % 3) * 1.5;
      for (const [dy, dz, sw, sh] of [
        [h / 2, 0, w, 0.5],
        [-h / 2, 0, w, 0.5],
        [0, w / 2, 0.5, h],
        [0, -w / 2, 0.5, h],
      ] as const)
        b.decor('box', [far - 2.8, 10 + dy, z + dz], [0.4, sh, sw], 'dark');
      b.decor('box', [far - 2.95, 10, z], [0.1, h - 0.6, w - 0.6], k % 2 ? 'accent' : 'glass', {
        glow: 0.25,
      });
    }
    for (const zc of [z0 - 14, z1 + 14])
      for (let k = -2; k <= 2; k++) b.column(FORGE_X + k * 5, -6, zc, 20, 0.8, 'base');
    // the final frame, over the far end of its deck
    const fz = z1 + 6;
    for (const sx of [-1, 1]) b.decor('box', [FORGE_X + sx * 9, 9, fz], [1.2, 18, 1.2], 'dark');
    b.decor('box', [FORGE_X, 18, fz], [19.2, 1.2, 1.2], 'dark');
    b.decor('box', [FORGE_X, 9, fz + 0.2], [17, 16, 0.1], 'glass', { glow: 0.4 });
  } else {
    // pieces of the five worlds, drifting
    const mats = ['base', 'alt', 'dark', 'base', 'alt'] as const;
    for (let k = 0; k < 12; k++) {
      const z = z0 - 10 + k * ((len + 20) / 12);
      const x = far - 6 - (k % 4) * 5,
        y = -2 + ((k * 5) % 7) * 3;
      b.decor('box', [x, y, z], [6 + (k % 3) * 2, 2 + (k % 2), 5 + (k % 4)], mats[k % 5], {
        r: [((k % 3) - 1) * 0.3, k * 0.4, ((k % 2) - 0.5) * 0.4],
        bob: 0.6,
      });
      if (k % 3 === 0) b.decor('box', [x, y + 2, z], [0.4, 3, 0.4], 'accent', { glow: 0.8 });
    }
    // empty frames turning in the air
    for (let k = 0; k < 5; k++) {
      const z = z0 + (k + 0.5) * (len / 5),
        y = 14 + (k % 2) * 5;
      for (const [dy, dz, sw, sh] of [
        [2.5, 0, 4, 0.4],
        [-2.5, 0, 4, 0.4],
        [0, 2, 0.4, 5],
        [0, -2, 0.4, 5],
      ] as const)
        b.decor('box', [FORGE_X - 4, y + dy, z + dz], [0.3, sh, sw], k % 2 ? 'accent' : 'base', {
          glow: k % 2 ? 0.7 : 0,
          bob: 1,
        });
    }
    // the halo of rifts
    b.ring(FORGE_X, 26, cz, 16, 0.5, [Math.PI / 2, 0, 0], [0, 0, 0.08], 'accent', 0.8);
    b.ring(FORGE_X, 30, cz, 22, 0.3, [Math.PI / 2, 0, 0], [0, 0, -0.05], 'glass', 0.5);
  }
}

// ----- the registry -----------------------------------------------------------------------------
export function generatedZones(): Record<string, ZoneEntry[]> {
  const out: Record<string, ZoneEntry[]> = {};
  for (const c of [4, 5, 6] as (4 | 5 | 6)[]) {
    const th = THEME[c];
    for (let k = 1; k <= LEVELS_PER_CHAPTER; k++) {
      const lid = levelId(c as ChapterId, k);
      const seed0 = c * 1000 + k * 97;
      const runZones = k === LEVELS_PER_CHAPTER ? 3 : 4;
      const list: ZoneEntry[] = [];
      for (let zi = 0; zi < runZones; zi++) {
        const id = `${lid}-${String.fromCharCode(97 + zi)}`;
        list.push({
          id,
          title: th.names[(k * 3 + zi) % th.names.length],
          // (overhaul phase 5: the chapter's own family of looks, environment/presets-late.ts)
          env: LATE_ENVS[c].zones[(k + zi) % LATE_ENVS[c].zones.length],
          load: async () => ({
            build: () =>
              runZone({
                id,
                seed: seed0 + zi * 13,
                chapter: c,
                level: k,
                zone: zi,
                last: zi === runZones - 1 && k !== LEVELS_PER_CHAPTER,
                levelId: lid,
              }),
          }),
        });
      }
      if (k === LEVELS_PER_CHAPTER)
        for (const ph of [0, 1, 2] as const) {
          const id = `${lid}-${String.fromCharCode(97 + runZones + ph)}`;
          list.push({
            id,
            title: ['The Approach', 'The Rising', 'The Heart'][ph],
            // the boss's own arena look, the same through all three phases
            env: LATE_ENVS[c].boss,
            load: async () => ({ build: () => bossZone(id, seed0 + 500 + ph, th.boss, ph, ph === 2) }),
          });
        }
      out[lid] = list;
      // (par: measured, runtime/par.ts GENERATED_PAR; an estimate only for a run not measured yet)
      GENERATED_PAR[lid] ??= runZones * 75 + (k === LEVELS_PER_CHAPTER ? 180 : 0);
    }
  }
  return out;
}
