/**
 * The covered bazaar (Chapter 1, 1-5; usable for any market): narrow lanes between shopfronts you
 * can see into, stalls heavy with goods that break, awnings that bounce the runner up to a second
 * level of play across the roofs, plank bridges over the lanes, stasis anchors standing in the
 * squares with the pockets of stopped air round them, frozen stallholders in their shells, and
 * blast barrels whose blast takes the statues near them.
 *
 *  - `bazaarLane`: a cursor piece: a lane between two rows of shops whose flat roofs are the roof
 *    level, stalls and goods down both sides, awnings, signs, washing across;
 *  - `bounceAwning`: an awning over a shop that throws the runner up onto the roofs;
 *  - `anchor`: a stasis anchor (a destroy-goal target) and the stasis pocket round it;
 *  - `frozenHolder`: a stallholder caught in a stasis shell (a breakable to free them);
 *  - `blastBarrel`: an explosive barrel whose blast, after a short fuse, hurts the enemies near it
 *    (a trap on the fight) and breaks the goods round it (a prop group for the destruction cascade);
 *  - `propGroups`: attach the zone's prop groups (stall rows that topple, barrels that explode) so
 *    the world runtime's destruction cascade chains them.
 *
 * Deterministic: variety comes from indices and the zone's seeded generator.
 */
import type { TrapDef } from '../../campaign/contract';
import type { Vec3Tuple } from '../../core/math';
import type { BreakableKind, LevelData, MatId } from '../types';
import type { ComposedLevel, WorldPlan } from '../world/compose';
import type { Behaviour, PropGroup } from '../world/props';
import { awning, stall, tileRoof, wallLantern, washing } from './halcyon';
import { wallZ } from './parts';
import type { Zone } from './zone';

/** A shop row's sizes: depth behind the front, storey height to the roof's top, wall thickness. */
export const SHOP = { depth: 4.2, h: 5.6, t: 0.5 } as const;

const GOODS: BreakableKind[] = ['urn', 'crate', 'barrel', 'urn', 'crate', 'lamp'];

/** Prop groups waiting to be attached to the zone's world plan when it is closed. */
const pending = new WeakMap<
  Zone,
  { behaviour: Behaviour; ids: string[]; dir: [number, number]; blast?: string[] }[]
>();

function group(
  zn: Zone,
  behaviour: Behaviour,
  ids: string[],
  dir: [number, number] = [0, 1],
  blast?: string[],
) {
  let l = pending.get(zn);
  if (!l) pending.set(zn, (l = []));
  l.push({ behaviour, ids, dir, blast });
}

/** A breakable with an id we can find again (prop groups, goal tags): `<zone>-m-<kind>-<n>`. */
export function prop(
  zn: Zone,
  kind: BreakableKind,
  x: number,
  y: number,
  z: number,
  o: { yaw?: number; scale?: number; ground?: number } = {},
) {
  const id = zn.uid('m-' + kind);
  zn.b.breakable(kind, x, y, z, { id, ...o });
  return id;
}

/**
 * One side's row of shops along the lane from z0 to z1: the front wall (shop openings every few
 * metres), the shops behind it with their counters and shelves, the back wall, and the flat roof
 * (the roof level: solid, with a low parapet and chimneys). `side` +1 is the runner's left.
 * Returns the roof's top height and its middle x.
 */
export function shopRow(
  zn: Zone,
  side: 1 | -1,
  z0: number,
  z1: number,
  o: { laneW: number; mat?: MatId; roof?: boolean; gaps?: [number, number][] } = { laneW: 6 },
) {
  const b = zn.b,
    x = zn.x,
    y = zn.y;
  const t = SHOP.t,
    D = SHOP.depth,
    H = SHOP.h;
  const xf = x + side * (o.laneW / 2 + t / 2);
  const xb = x + side * (o.laneW / 2 + t + D + t / 2);
  const len = z1 - z0;
  // shop openings every 5.5 m, 2.8 wide
  const n = Math.max(1, Math.floor(len / 5.5));
  const ops = [];
  for (let i = 0; i < n; i++) ops.push({ c: z0 + (i + 0.5) * (len / n), w: 2.8, h: 3 });
  wallZ(zn, xf, z0, z1, y, H, t, ops, { mat: o.mat ?? 'base' });
  wallZ(zn, xb, z0, z1, y, H, t, [], { mat: o.mat ?? 'base' });
  // the shops' floor, and the roof over the row (carried by its walls)
  const fx = x + side * (o.laneW / 2 + t + D / 2);
  b.plat(fx, y, (z0 + z1) / 2, D, len, { h: 0.5, mat: 'dark' });
  const roofTop = y + H + 0.4;
  if (o.roof !== false) {
    const rx = x + side * (o.laneW / 2 + t + D / 2);
    const s = b.solid({ p: [rx, y + H + 0.2, (z0 + z1) / 2], s: [D + 2 * t, 0.4, len], mat: 'alt' });
    zn.noSupport.add(s);
    // parapet on the outer edge, chimneys and water jars on the roof
    b.decor(
      'box',
      [x + side * (o.laneW / 2 + 2 * t + D - 0.15), roofTop + 0.35, (z0 + z1) / 2],
      [0.3, 0.7, len],
      'base',
    );
    for (let k = 0; k < Math.floor(len / 14); k++) {
      const zz = z0 + 7 + k * 14;
      b.decor('box', [x + side * (o.laneW / 2 + t + D - 0.6), roofTop + 0.9, zz], [0.8, 1.8, 0.8], 'base');
      b.decor('box', [x + side * (o.laneW / 2 + t + D - 0.6), roofTop + 1.85, zz], [1, 0.15, 1], 'dark');
    }
    // the town beyond: tiled roofs behind the row, one storey up
    tileRoof(zn, x + side * (o.laneW / 2 + 2 * t + D + 5), roofTop + 2.6, (z0 + z1) / 2, 10, len, 'z');
    b.decor(
      'box',
      [x + side * (o.laneW / 2 + 2 * t + D + 5), (zn.ground + roofTop + 2.6) / 2, (z0 + z1) / 2],
      [10, roofTop + 2.6 - zn.ground, len],
      o.mat ?? 'base',
    );
  }
  // inside each shop: a counter, a shelf of goods, a lamp; the goods on the counter break
  for (let i = 0; i < n; i++) {
    const zc = z0 + (i + 0.5) * (len / n);
    const k = (((i + (side > 0 ? 0 : 3) + Math.round(z0)) % 6) + 6) % 6;
    b.decor('box', [x + side * (o.laneW / 2 + t + 1.4), y + 0.5, zc], [0.8, 1, 2.4], 'dark');
    b.decor('box', [x + side * (o.laneW / 2 + t + D - 0.3), y + 1.6, zc], [0.5, 0.1, 3.2], 'dark');
    b.decor('box', [x + side * (o.laneW / 2 + t + D - 0.3), y + 2.4, zc], [0.5, 0.1, 3.2], 'dark');
    for (let j = -1; j <= 1; j++)
      b.decor(
        'orb',
        [x + side * (o.laneW / 2 + t + D - 0.3), y + 1.85, zc + j * 0.9],
        [0.4, 0.35, 0.4],
        j === 0 ? 'accent' : 'glass',
        {
          glow: j === 0 ? 0.3 : undefined,
        },
      );
    prop(zn, GOODS[k], x + side * (o.laneW / 2 + t + 1.4), y + 1, zc - 0.6, { scale: 0.6 });
    prop(
      zn,
      GOODS[(k + 2) % 6] === 'lamp' ? 'urn' : GOODS[(k + 2) % 6],
      x + side * (o.laneW / 2 + t + 1.4),
      y + 1,
      zc + 0.6,
      { scale: 0.55 },
    );
    wallLantern(zn, x + side * (o.laneW / 2 + t + 0.05), y + 3.6, zc, -side as 1 | -1);
  }
  return { roofTop, roofX: x + side * (o.laneW / 2 + t + D / 2), front: xf };
}

export interface LaneOpts {
  /** Lane width between the shopfronts (default 6). */
  w?: number;
  /** Stalls standing out into the lane: [z from the start, side]. Their goods break. */
  stalls?: [number, 1 | -1][];
  /** Awnings that throw the runner onto the roofs: [z from the start, side]. */
  bounces?: [number, 1 | -1][];
  /** Washing lines across at these distances. */
  washing?: number[];
  /** Plank bridges between the two rows' roofs at these distances. */
  planks?: number[];
  cp?: boolean;
  /** Write the default line down the lane (default true). */
  line?: boolean;
}

/**
 * A lane `len` metres long between two rows of shops (their roofs are the roof level), with
 * stalls, signs, washing and awnings. Returns both rows' roofs (for the roof route).
 */
export function bazaarLane(zn: Zone, len: number, o: LaneOpts = {}) {
  const b = zn.b,
    x = zn.x,
    y = zn.y,
    z0 = zn.z;
  const w = o.w ?? 6;
  b.plat(x, y, z0 + len / 2, w, len, { mat: 'base' });
  if (o.cp) zn.checkpoint(z0 + 3, 0, y, [w, 5, 3]);
  const L = shopRow(zn, 1, z0, z0 + len, { laneW: w });
  const R = shopRow(zn, -1, z0, z0 + len, { laneW: w, mat: 'base' });
  // stalls out in the lane: a counter (decor) with goods that break, toppling down the row
  for (const [dz, side] of o.stalls ?? []) {
    const zz = z0 + dz,
      sx = x + side * (w / 2 - 0.9);
    stall(zn, sx, y, zz, 2.6, (Math.round(dz) % 2 ? 'alt' : 'glass') as MatId);
    const ids: string[] = [];
    for (let k = -1; k <= 1; k++)
      ids.push(prop(zn, k ? 'urn' : 'crate', sx, y + 1, zz + k * 0.8, { scale: 0.55 }));
    ids.push(prop(zn, 'crate', sx - side * 0.2, y, zz + 1.9, { yaw: dz }));
    ids.push(prop(zn, 'barrel', sx, y, zz - 1.9, {}));
    group(zn, 'topple', ids, [0, 1]);
  }
  for (const [dz, side] of o.bounces ?? []) bounceAwning(zn, x + side * (w / 2), y, z0 + dz, side, L.roofTop);
  for (const dz of o.washing ?? [])
    washing(zn, x - w / 2, z0 + dz, x + w / 2, z0 + dz + 0.6, y + 4.4, Math.round(dz));
  for (const dz of o.planks ?? []) {
    // a plank bridge between the roofs, its rope rails
    const s = b.solid({ p: [x, L.roofTop - 0.15, z0 + dz], s: [w - 0.02, 0.3, 1.4], mat: 'dark' });
    zn.noSupport.add(s);
    for (const e of [-0.65, 0.65])
      b.decor('box', [x, L.roofTop + 0.9, z0 + dz + e], [w + 1, 0.05, 0.05], 'dark');
  }
  // hanging signs over the lane, lamps on brackets
  for (let zz = z0 + 4, k = 0; zz < z0 + len - 2; zz += 9, k++) {
    const side = k % 2 ? 1 : -1;
    b.decor('box', [x + side * (w / 2 - 0.6), y + 3.9, zz], [1.2, 0.06, 0.06], 'dark');
    prop(zn, 'hangSign', x + side * (w / 2 - 1.1), y + 3.4, zz, { yaw: Math.PI / 2 });
  }
  if (o.line !== false) zn.pt(0, 0, z0 + len - 1);
  zn.z = z0 + len;
  return { L, R, z0, z1: z0 + len, y };
}

/**
 * An awning over a shopfront at (x, y, z) on side `side` that throws the runner up and in onto
 * the roof at `roofTop`: run and jump at it.
 */
export function bounceAwning(zn: Zone, x: number, y: number, z: number, side: 1 | -1, roofTop: number) {
  const b = zn.b;
  awning(zn, x, y, z, 3, 1.5, -side as 1 | -1, 'glass');
  b.decor('box', [x - side * 0.8, y + 2.55, z], [1.5, 0.12, 3], 'accent', { glow: 0.35 });
  const rise = roofTop - y + 0.6;
  b.entity({
    type: 'jumppad',
    p: [x - side * 0.8, y + 2.45, z],
    s: [1.6, 0.9, 3],
    v: [side * 3.2, Math.sqrt(2 * 28 * rise), 2.5],
    spring: 1,
  });
}

/**
 * A stasis anchor: a tall crystal spike (a breakable with id `id`, which also fires `id` when it
 * breaks) on its iron foot, the pocket of stopped air round it (slows the runner until the anchor
 * breaks), and the frozen dust hanging in it.
 */
export function anchor(zn: Zone, id: string, x: number, y: number, z: number, pocket: Vec3Tuple = [9, 4, 9]) {
  const b = zn.b;
  b.breakable('pylon', x, y + 0.4, z, { id, scale: 2.2, fires: id, ground: y });
  b.decor('box', [x, y + 0.2, z], [1.8, 0.4, 1.8], 'dark');
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + 0.4;
    b.decor('shard', [x + Math.cos(a) * 1.1, y + 0.7, z + Math.sin(a) * 1.1], [0.35, 0.9, 0.35], 'glass', {
      glow: 0.6,
      r: [0.3, a, 0.2],
    });
  }
  b.entity({ type: 'gravity', p: [x, y + pocket[1] / 2, z], s: pocket, scale: 0.75, slow: 3.6, until: id });
  // dust hanging still in the air round it
  for (let k = 0; k < 10; k++) {
    const a = k * 2.39996,
      r = 1.6 + (k % 4) * 0.8;
    b.decor(
      'orb',
      [x + Math.cos(a) * r, y + 0.8 + (k % 5) * 0.55, z + Math.sin(a) * r],
      [0.12, 0.12, 0.12],
      'glass',
      { glow: 0.8 },
    );
  }
}

/** A stallholder frozen mid-step inside a stasis shell (a breakable crystal `id`): cut it to free them. */
export function frozenHolder(zn: Zone, id: string, x: number, y: number, z: number, yaw = 0) {
  const b = zn.b;
  // the figure: legs, a body in an apron, arms reaching for a dropped jar, a head
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const at = (dx: number, dy: number, dz: number): Vec3Tuple => [
    x + dx * c + dz * s,
    y + dy,
    z - dx * s + dz * c,
  ];
  b.decor('box', at(-0.15, 0.45, 0), [0.22, 0.9, 0.22], 'dark', { r: [0, yaw, 0] });
  b.decor('box', at(0.15, 0.45, 0.15), [0.22, 0.9, 0.22], 'dark', { r: [0.3, yaw, 0] });
  b.decor('box', at(0, 1.25, 0.05), [0.55, 0.75, 0.32], 'alt', { r: [0.15, yaw, 0] });
  b.decor('box', at(0, 1.05, 0.2), [0.5, 0.6, 0.05], 'base', { r: [0.15, yaw, 0] });
  b.decor('box', at(0, 1.4, 0.45), [0.6, 0.12, 0.5], 'alt', { r: [0.5, yaw, 0] });
  b.decor('orb', at(0, 1.85, 0.12), [0.32, 0.36, 0.32], 'base');
  b.decor('orb', at(0, 0.9, 0.9), [0.3, 0.38, 0.3], 'glass', { glow: 0.2 });
  // the shell
  b.breakable('prism', x, y - 0.6, z, { id, scale: 2.4, ground: y });
}

/**
 * A blast barrel at (x, y, z) in fight `fight`'s space: breaking it fires `ev`; after a short fuse
 * the blast takes the enemies within `r` metres (a trap of the fight), and the goods round it go
 * with it (an explosive prop group). Returns the trap for the fight's `traps`.
 */
export function blastBarrel(zn: Zone, x: number, y: number, z: number, r = 3.4): TrapDef {
  const b = zn.b;
  const ev = 'boom-' + zn.uid('barrel');
  const id = zn.uid('m-blast');
  b.breakable('blastBarrel', x, y, z, { id, fires: ev });
  // a couple of crates stacked by it that go up with it
  const near = [
    prop(zn, 'crate', x + 0.9, y, z + 0.4, { yaw: 0.3 }),
    prop(zn, 'crate', x - 0.7, y, z - 0.6, { yaw: -0.2, scale: 0.8 }),
  ];
  group(zn, 'explode', [id, ...near], [0, 1], near);
  // the scorched awning pole that falls when it goes (what the blast throws about)
  b.entity({
    type: 'structure',
    on: ev,
    p: [x + 1.4, y, z + 1.2],
    warn: 0.75,
    steps: [{ t: 0.35, rot: [1, 0, 0, 70], ease: 'in' }],
    fall: 1.5,
    parts: [{ p: [0, 1.4, 0], s: [0.12, 2.8, 0.12], mat: 'dark' }],
  });
  return {
    id: ev,
    kind: 'drop',
    event: ev,
    delay: 0.75,
    area: { p: [x, y + 1, z], s: [r * 2, 3, r * 2] },
    damage: 3,
  };
}

/**
 * Attach the zone's prop groups (stall rows, blast barrels) to its world plan after it is closed,
 * so the destruction cascade chains them. Ids that the zone dropped are skipped.
 */
export function propGroups(zn: Zone, d: LevelData) {
  const l = pending.get(zn);
  if (!l?.length) return 0;
  const index = new Map(d.breakables.map((bk, i) => [bk.id, i]));
  const groups: PropGroup[] = [];
  for (const g of l) {
    const members = g.ids.map((id) => index.get(id)).filter((i): i is number => i !== undefined);
    if (members.length < 2) continue;
    groups.push({
      id: zn.uid('group'),
      archetype: g.behaviour === 'explode' ? 'powderCache' : 'urnRow',
      behaviour: g.behaviour,
      members,
      dir: g.dir,
      blast: g.blast?.map((id) => index.get(id)).filter((i): i is number => i !== undefined),
    });
  }
  const c = d as ComposedLevel;
  const plan: WorldPlan = c.world ?? {
    levelId: 'campaign-zone',
    motif: 'a campaign zone',
    stretches: [],
    landmarks: [],
    setPieces: [],
    groups: [],
    details: [],
    stats: { decor: 0, structures: 0, rejected: 0, moving: 0, props: 0, lineLength: 0, refused: {} },
  };
  plan.groups.push(...groups);
  c.world = plan;
  return groups.length;
}
