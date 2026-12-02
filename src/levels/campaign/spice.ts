/**
 * The run pass: what makes a campaign run feel like a Trial run, applied to every zone as it is
 * built (index.ts), after the zone's own geometry and fights.
 *
 *  - the world is filled: more district structures along both sides of the line, in the chapter's
 *    own districts, so no stretch of a run is empty;
 *  - the world moves: slabs and stones drift up and down well off the line;
 *  - things to smash through: clusters of crates, barrels, urns and fences beside and on the line
 *    (breakables never block: running into them or cutting them breaks them);
 *  - gravity: low-gravity pockets on long flat stretches (jump in them and you float);
 *  - world flips: on some long straights the world turns over once around the runner as they pass;
 *  - special abilities: power-ups along the line (blade, wave, burst, haste, sky);
 *  - comic words that burst at each surprise.
 *
 * Seeded by the zone, so a zone is the same every time it is built (deterministic), but every zone
 * is different from the next. Nothing here sits on a fight's floor or the route's jumps.
 */
import { dressZone } from '../kit/dressing';
import type { DistrictId } from '../world/districts';
import type { BreakableKind, LevelData, PowerKind } from '../types';
import type { Vec3Tuple } from '../../core/math';

/** A small seeded random number generator (mulberry32). */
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
const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

const DISTRICTS: Record<string, Partial<Record<DistrictId, number>>> = {
  '1': { rooftops: 1, colonnade: 0.6, metropolis: 0.3 },
  '2': { ruins: 1, drift: 0.5, rooftops: 0.4 },
  '3': { foundry: 1, machine: 0.8, scaffold: 0.5 },
  '4': { canyon: 1, expanse: 0.6, drift: 0.4 },
  '5': { colonnade: 1, expanse: 0.7, ruins: 0.3 },
  '6': { drift: 1, ruins: 0.6, scaffold: 0.5, machine: 0.3 },
};
const SMASH: BreakableKind[][] = [
  ['crate', 'crate', 'barrel'],
  ['urn', 'urn', 'crate'],
  ['fence', 'barrel', 'crate'],
  ['container', 'crate'],
  ['barrier', 'crate', 'urn'],
];
const POWERS: PowerKind[] = ['haste', 'sky', 'blade', 'wave', 'burst'];
const LOWG = ['ZERO-G!', 'FLOAT!', 'WEIGHTLESS!', 'LIFT-OFF!'];
const FLIP = ['WORLD FLIP!', 'UPSIDE DOWN!', 'TOPSY-TURVY!', 'SPIN CITY!'];
const SMASHW = ['SMASH!', 'CRASH!', 'KER-RUNCH!', 'WHAM!'];
const POWERW = ['POWER UP!', 'SUPERCHARGED!', 'AWAKEN!'];

interface Seg {
  a: Vec3Tuple;
  b: Vec3Tuple;
  len: number;
  /** Distance along the line at a. */
  d: number;
  /** The runner jumps, waits or swings here (keep the run pass off it). */
  busy: boolean;
}

/** Enemy kinds that make a zone a boss's stage. */
const BOSS_KINDS = new Set(['gatekeeper', 'sable', 'tidemother', 'anvil', 'chorus', 'prime', 'curator']);

export function spice(d: LevelData, zoneId: string, zoneIndex: number): LevelData {
  if (d.campaign?.spiced) return d;
  const r = rng(hash(zoneId) ^ 0x9e3779b9);
  const chapter = /^c(\d)/.exec(zoneId)?.[1] ?? '1';
  // a boss zone is the boss's stage: no extra buildings or slabs in front of it, no world flips,
  // gravity pockets or power-ups in the middle of its fight (smash-throughs off its floors stay)
  const boss = (d.campaign?.fights ?? []).some((f) =>
    f.waves.some((w) => w.spawns.some((sp) => BOSS_KINDS.has(sp.kind))),
  );
  // campaign zones stand on a ground 20 m below their lowest line
  const ground = -20;

  // ----- the line ------------------------------------------------------------------------------
  const pts = d.bot;
  const segs: Seg[] = [];
  let dist = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i].p,
      b = pts[i + 1].p;
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const busy = !!(pts[i].act || pts[i + 1].act) || Math.abs(b[1] - a[1]) > 0.3;
    segs.push({ a, b, len, d: dist, busy });
    dist += len;
  }
  // overhaul phase 4: the run-up to a jump and the landing after it count as busy too (a crate on
  // a narrow landing knocks the runner off its edge)
  // (overhaul phase 4: the generated chapters (4 to 6). The hand-built chapters keep the run pass
  // exactly as their routes were tuned with: their placements are left as they were)
  const guard = Number(chapter) >= 4;
  const near = segs.map((sg) => sg.busy);
  if (guard) for (let i = 0; i < segs.length; i++) if (near[i - 1] || near[i + 1]) segs[i].busy = true;
  /** No jump, wall-run or climb within `r` metres along the line either way (haste or sky there
   * changes every jump after it). */
  const calm = (z: number, r: number) =>
    !guard || !segs.some((sg, i) => near[i] && sg.d + sg.len > z - r && sg.d < z + r);
  // fight floors: nothing of ours lands on them
  const floors = (d.campaign?.fights ?? []).flatMap((f) => f.floors ?? []);
  const onFight = (p: Vec3Tuple) =>
    floors.some((fl) => {
      if (Math.abs(fl.y - p[1]) > 3) return false;
      const xs = fl.poly.map((q) => q[0]),
        zs = fl.poly.map((q) => q[1]);
      return (
        p[0] > Math.min(...xs) - 2 &&
        p[0] < Math.max(...xs) + 2 &&
        p[2] > Math.min(...zs) - 2 &&
        p[2] < Math.max(...zs) + 2
      );
    });
  // overhaul phase 4: the level's own mechanisms (boost pads, collapsing floors, movers, fields,
  // presses, lifts): a gravity pocket, a world flip or a power-up beside one of them throws the
  // runner off the line (a boost in low gravity launches them into the void). Keep well clear.
  const mech: Vec3Tuple[] = [];
  for (const en of d.entities as { type: string; p?: Vec3Tuple; path?: Vec3Tuple[] }[]) {
    const q = en.p ?? en.path?.[0];
    if (q) mech.push(q);
  }
  const nearMech = (p: Vec3Tuple, r = 16) =>
    guard && mech.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < r);
  // and every jump, wall-run or wait on either route (the shard route leaves the main line and
  // comes back to it: what is beside the main line can be on it)
  const acts: Vec3Tuple[] = [...pts, ...(d.campaign?.shardRoute ?? [])].filter((q) => q.act).map((q) => q.p);
  const nearAct = (p: Vec3Tuple, r = 22) =>
    guard && acts.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < r);
  // a drifting slab stays clear of both routes (a slab across a jump's arc ends the jump)
  const route = [...pts, ...(d.campaign?.shardRoute ?? [])].map((q) => q.p);
  const clearOfRoutes = (p: Vec3Tuple, r: number) =>
    !guard || !route.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < r && Math.abs(q[1] - p[1]) < 14);
  const at = (s: Seg, t: number): Vec3Tuple => [
    s.a[0] + (s.b[0] - s.a[0]) * t,
    s.a[1] + (s.b[1] - s.a[1]) * t,
    s.a[2] + (s.b[2] - s.a[2]) * t,
  ];
  const side = (s: Seg): [number, number] => {
    const l = s.len || 1;
    return [-(s.b[2] - s.a[2]) / l, (s.b[0] - s.a[0]) / l];
  };
  const comics = (d.comics ??= []);
  const word = (list: string[]) => list[Math.floor(r() * list.length)];

  // ----- fill the world: a second, denser pass of the chapter's districts --------------------------
  if (dist > 40 && !boss) {
    try {
      dressZone(d, ground, {
        seed: hash(zoneId + ':fill'),
        districts: DISTRICTS[chapter] ?? DISTRICTS['1'],
        density: 1.1,
        details: Object.keys(DISTRICTS[chapter] ?? DISTRICTS['1']) as DistrictId[],
        kerbs: false,
        groundPlane: false,
      });
    } catch {
      // a zone whose line the dresser cannot follow keeps the dressing it was built with
    }
  }

  // ----- the world moves: drifting slabs off the line ----------------------------------------------
  for (let k = 0, n = boss ? 0 : Math.min(10, Math.floor(dist / 30)); k < n; k++) {
    const s = segs[Math.floor(r() * segs.length)];
    if (!s || s.len < 1) continue;
    const p = at(s, r());
    const [nx, nz] = side(s);
    const off = (r() < 0.5 ? -1 : 1) * (16 + r() * 14);
    const x = p[0] + nx * off,
      z = p[2] + nz * off,
      y = p[1] + 2 + r() * 10;
    const w = 3 + r() * 5;
    if (!clearOfRoutes([x, y, z], w + 9)) continue;
    d.entities.push({
      type: 'mover',
      id: `${zoneId}-drift-${k}`,
      s: [w, 0.8 + r() * 1.6, w * (0.6 + r() * 0.8)],
      path: [
        [x, y, z],
        [x + (r() - 0.5) * 6, y + 3 + r() * 5, z + (r() - 0.5) * 6],
      ],
      speed: 0.6 + r() * 0.9,
      phase: r() * 6,
      mode: 'pingpong',
      mat: r() < 0.5 ? 'alt' : 'base',
    } as never);
  }

  // ----- smash-throughs: clusters of breakables beside and on the line --------------------------
  let bid = 0;
  const bks = d.breakables;
  for (let z = 14 + r() * 10; z < dist - 10; z += 22 + r() * 18) {
    const s = segs.find((q) => z >= q.d && z < q.d + q.len);
    if (!s || s.busy || s.len < 4) continue;
    const p = at(s, (z - s.d) / s.len);
    if (onFight(p)) continue;
    const [nx, nz] = side(s);
    const set = SMASH[Math.floor(r() * SMASH.length)];
    const centre = r() < 0.35; // sometimes right on the line: run through it
    for (let i = 0; i < set.length; i++) {
      const o = centre ? (i - (set.length - 1) / 2) * 1.1 : (r() < 0.5 ? -1 : 1) * (1.6 + r() * 1.2);
      const along = (r() - 0.5) * 2;
      const fx = (s.b[0] - s.a[0]) / s.len,
        fz = (s.b[2] - s.a[2]) / s.len;
      bks.push({
        id: `${zoneId}-smash-${bid++}`,
        kind: set[i],
        p: [p[0] + nx * o + fx * along, p[1], p[2] + nz * o + fz * along],
        yaw: r() * Math.PI * 2,
        ground: p[1],
      });
    }
    if (centre && r() < 0.5) comics.push({ p: [p[0], p[1] + 1.5, p[2]], s: [4, 3, 2], word: word(SMASHW) });
  }

  // ----- gravity pockets on long flat stretches ------------------------------------------------------
  let pockets = 0;
  for (const s of segs) {
    if (boss || pockets >= 2 || s.busy || s.len < 14 || !calm(s.d + s.len / 2, s.len / 2 + 20)) continue;
    const mid = at(s, 0.5);
    if (onFight(mid) || nearMech(mid, 24) || nearAct(mid, s.len / 2 + 16) || r() > 0.45) continue;
    const ax = Math.abs(s.b[0] - s.a[0]) > Math.abs(s.b[2] - s.a[2]);
    const len = s.len * 0.8;
    d.entities.push({
      type: 'gravity',
      id: `${zoneId}-lowg-${pockets}`,
      p: [mid[0], mid[1] + 4, mid[2]],
      s: ax ? [len, 8, 7] : [7, 8, len],
      scale: 0.42,
    } as never);
    const a = at(s, 0.12);
    comics.push({ p: [a[0], a[1] + 1.5, a[2]], s: [6, 3, 2.5], word: word(LOWG) });
    // a crystal ring over it, so it reads as a place
    d.decor.push({
      shape: 'ring',
      p: [mid[0], mid[1] + 3.5, mid[2]],
      s: [5, 5, 0.3],
      mat: 'accent',
      glow: 0.6,
    } as never);
    pockets++;
  }

  // ----- world flips: once or twice a zone, on a long straight ---------------------------------------
  const flips = (d.flips ??= []);
  for (const s of segs) {
    if (boss || flips.length >= (zoneIndex % 2 === 0 ? 1 : 2) || s.len < 10) continue;
    if (r() > 0.3) continue;
    const p = at(s, 0.3);
    if (onFight(p) || nearMech(p) || nearAct(p)) continue;
    flips.push({ p: [p[0], p[1] + 1.5, p[2]], s: [8, 4, 8], dir: r() < 0.5 ? 1 : -1 });
    comics.push({ p: [p[0], p[1] + 1.5, p[2]], s: [8, 4, 8], word: word(FLIP) });
  }

  // ----- special abilities: power-ups along the line ------------------------------------------------
  const pus = (d.powerups ??= []);
  let pu = 0;
  for (let z = 30 + r() * 20; z < dist - 15 && pu < (boss ? 0 : 3); z += 70 + r() * 50) {
    const s = segs.find((q) => z >= q.d && z < q.d + q.len);
    if (!s || s.busy || !calm(z, 30)) continue;
    const p = at(s, (z - s.d) / s.len);
    if (nearMech(p, 12) || nearAct(p, 26)) continue;
    pus.push({ kind: POWERS[Math.floor(r() * POWERS.length)], p: [p[0], p[1] + 1.2, p[2]] });
    comics.push({ p: [p[0], p[1] + 1.2, p[2]], s: [3, 3, 3], word: word(POWERW) });
    pu++;
  }

  // overhaul phase 7: chapters 1 to 3 keep their placements (their routes were measured with them),
  // but no low-gravity pocket may sit where a launcher throws the runner: a jump pad or boost in
  // low gravity carries them over the roof they aim for (1-3's spice rows). Those are dropped,
  // with their word, after the pass (so nothing else in the pass moves).
  if (!guard) {
    const launchers = (d.entities as { type: string; p?: Vec3Tuple }[])
      .filter((en) => (en.type === 'jumppad' || en.type === 'boost') && en.p)
      .map((en) => en.p!);
    const thrown = (en: { p: Vec3Tuple; s: Vec3Tuple }) =>
      launchers.some(
        (q) => Math.max(0, Math.hypot(q[0] - en.p[0], q[2] - en.p[2]) - Math.max(en.s[0], en.s[2]) / 2) < 16,
      );
    // nor over a jump on either route: low gravity sends a side jump far past its ledge (3-6's
    // shard route off the causeway)
    // (a jump's take-off and where it lands: either inside the pocket)
    const jumps = [pts, d.campaign?.shardRoute ?? []].flatMap((route) =>
      route.flatMap((q, i) => (q.act?.split('+').includes('j') ? [q, route[i + 1]].filter(Boolean) : [])),
    );
    const overJump = (en: { p: Vec3Tuple; s: Vec3Tuple }) =>
      jumps.some(
        (q) =>
          Math.abs(q.p[0] - en.p[0]) < en.s[0] / 2 + 2 &&
          Math.abs(q.p[2] - en.p[2]) < en.s[2] / 2 + 2 &&
          Math.abs(q.p[1] - en.p[1]) < en.s[1] / 2 + 2,
      );
    const gone = (d.entities as { type: string; id?: string; p: Vec3Tuple; s: Vec3Tuple }[]).filter(
      (en) => en.type === 'gravity' && en.id?.startsWith(`${zoneId}-lowg-`) && (thrown(en) || overJump(en)),
    );
    // nor Haste where the line waits to board something (a dish arm, a lift, a barge): the runner
    // arrives too fast to stop on it (1-6's west dish arm)
    const waits = [...pts, ...(d.campaign?.shardRoute ?? [])]
      .filter((q) => q.act?.split('+').some((t) => /^(w|w2|hold)$|^(until|phase):/.test(t)))
      .map((q) => q.p);
    const pus = d.powerups ?? [];
    for (let i = pus.length - 1; i >= 0; i--) {
      const pu = pus[i];
      if (pu.kind !== 'haste' || !waits.some((q) => Math.hypot(q[0] - pu.p[0], q[2] - pu.p[2]) < 40))
        continue;
      pus.splice(i, 1);
      const k = comics.findIndex(
        (c) => POWERW.includes(c.word) && Math.hypot(c.p[0] - pu.p[0], c.p[2] - pu.p[2]) < 1,
      );
      if (k >= 0) comics.splice(k, 1);
    }
    if (gone.length) {
      d.entities = d.entities.filter((en) => !gone.includes(en as never));
      const inside = (c: { p: number[] }, g: { p: Vec3Tuple; s: Vec3Tuple }) =>
        Math.abs(c.p[0] - g.p[0]) < g.s[0] / 2 + 6 && Math.abs(c.p[2] - g.p[2]) < g.s[2] / 2 + 6;
      for (let i = comics.length - 1; i >= 0; i--)
        if (LOWG.includes(comics[i].word) && gone.some((g) => inside(comics[i], g))) comics.splice(i, 1);
    }
  }
  // overhaul phase 7: chapters 4 to 6: no Skybound or Haste within reach of the shard's ledge. Either
  // lasts long enough (12 to 16 s) to carry the runner up onto the ledge and off its far side
  // (4-4's shard route); dropped after the pass, with their words, so nothing else moves
  const shardAt = d.campaign?.shard?.p;
  if (guard && shardAt && d.powerups) {
    const pus = d.powerups;
    for (let i = pus.length - 1; i >= 0; i--) {
      const pu = pus[i];
      if (
        (pu.kind !== 'sky' && pu.kind !== 'haste') ||
        Math.hypot(pu.p[0] - shardAt[0], pu.p[2] - shardAt[2]) > 180
      )
        continue;
      pus.splice(i, 1);
      const k = comics.findIndex(
        (c) => POWERW.includes(c.word) && Math.hypot(c.p[0] - pu.p[0], c.p[2] - pu.p[2]) < 1,
      );
      if (k >= 0) comics.splice(k, 1);
    }
  }
  // overhaul phase 7: the run pass's words never crowd each other: of words within 14 m of
  // each other, only the first stays (a power-up's word beside a flip's beside a smash's stacked)
  const kept: typeof comics = [];
  for (const c of comics)
    if (!kept.some((k) => Math.hypot(k.p[0] - c.p[0], k.p[2] - c.p[2]) < 14 && Math.abs(k.p[1] - c.p[1]) < 6))
      kept.push(c);
  comics.splice(0, comics.length, ...kept);
  if (d.campaign) d.campaign.spiced = true;
  return d;
}
