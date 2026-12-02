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
import { lane } from '../kit/joins';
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

/** Each chapter's looks, one per zone in turn, and its enemies. */
const THEME: Record<
  4 | 5 | 6,
  { envs: string[]; enemies: EnemyKind[]; boss: 'chorus' | 'prime' | 'curator'; names: string[] }
> = {
  4: {
    envs: ['faceted', 'verticality', 'inkfalls', 'breakpoint'],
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
    envs: ['awakening', 'breakpoint', 'faceted', 'training'],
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
    envs: ['shiftpoint', 'core', 'momentum', 'blockfall'],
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

/** The deck the sections are drawn from. */
const DECK: [number, (zn: Zone, r: R) => void][] = [
  [3, (zn, r) => zn.course.gaps(2 + Math.floor(r() * 2), 3.2 + r() * 0.5)],
  [2, (zn) => zn.course.stairs(3, 0.8)],
  [2, (zn) => zn.course.collapseRun(4)],
  [2, (zn) => zn.course.wallChain()],
  [1, (zn) => zn.course.chute(4, 20)],
  [2, (zn) => lift(zn, 6)],
  [1, (zn) => belt(zn, 30)],
  [2, (zn, r) => rail(zn, 26 + Math.floor(r() * 8), { drop: 1 })],
  [1, (zn) => pressRow(zn)],
  [2, (zn) => flipTunnel(zn)],
  [2, (zn) => floatGap(zn)],
  [2, (zn) => topple(zn)],
];
const DECK_W = DECK.reduce((n, d) => n + d[0], 0);
function draw(r: R) {
  let t = r() * DECK_W;
  for (const d of DECK) if ((t -= d[0]) <= 0) return d[1];
  return DECK[0][1];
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
  for (let i = 0; i < n; i++) {
    draw(r)(zn, r);
    if (++sinceCp >= 2) {
      lane(zn, 6, 10, { cp: true });
      sinceCp = 0;
    }
    // the shard: once a level, off the line on the second zone
    if (o.zone === 1 && i === 2) {
      const z0 = zn.z,
        x = zn.x,
        y = zn.y;
      b.plat(x, y, z0 + 8, 10, 16, { mat: 'dark' });
      const sx = x + 9;
      b.plat(sx, y + 1.6, z0 + 8, 5, 6, { mat: 'alt' });
      zn.shard(sx, y + 2.8, z0 + 8);
      zn.detour(
        [x + 2.5, y, z0 + 6, 'j', 0.8],
        [sx, y + 1.6, z0 + 8, undefined, 0.8],
        [x + 2, y, z0 + 12, undefined, 1.2],
      );
      zn.pt(0, 0, z0 + 14);
      zn.z = z0 + 16;
    }
    // the fight: one an zone, two thirds of the way along
    if (i === Math.floor(n * 0.66)) {
      const fight = `${o.id}-fight`;
      const pool = th.enemies;
      const count = 2 + Math.min(3, o.level);
      const spawns = Array.from({ length: count }, (_, k) => {
        const kind = pool[(k + o.zone + o.level) % pool.length];
        return {
          kind,
          x: (k % 3) * 6 - 6,
          z: 6 + Math.floor(k / 3) * 5,
          ...(k === 0 && o.level >= 4 ? { hardElite: true } : {}),
        };
      });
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
        waves: [{ spawns: spawns as never }],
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
  return done(zn);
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
  const b = zn.b,
    c = zn.course;
  const zStart = zn.z - 20;
  const targets: { p: [number, number, number]; ev: string }[] = [];
  const nT = phase === 0 ? 3 : 2;
  for (let i = 1; i <= nT; i++) {
    if (i > 1) c.gaps(2, 3.4);
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 8, 12, 16, { mat: 'base' });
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
          env: th.envs[(k + zi) % th.envs.length],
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
            env: th.envs[ph % th.envs.length],
            load: async () => ({ build: () => bossZone(id, seed0 + 500 + ph, th.boss, ph, ph === 2) }),
          });
        }
      out[lid] = list;
      // par: about 75 s a run zone and 60 s a boss zone, for a good run
      GENERATED_PAR[lid] = runZones * 75 + (k === LEVELS_PER_CHAPTER ? 180 : 0);
    }
  }
  return out;
}
