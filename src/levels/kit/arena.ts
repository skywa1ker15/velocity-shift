/**
 * Arena: a walled court (or roofed hall) for a fight.
 *
 * Built at the zone's cursor, heading +Z: the runner comes in by a door in the near wall and
 * leaves by one in the far wall. Inside: cover (walls, plinths, basins), raised parts with steps,
 * spawn points in waves, traps (things that can be dropped or toppled: see trapDrop / trapTopple)
 * and a gate on the way out that a level event raises.
 *
 * It emits the colliders and decoration, a checkpoint outside the door, the bot's line through the
 * court, and the contract's `FightDef`: a convex floor for the court and one per raised part (with
 * jump links both ways), the trigger just inside the door, barriers across both doors, the cover
 * as obstacles, and the traps.
 *
 * Positions inside the court are given from its centre: x across (+ = the runner's left), z along.
 */
import type { EnemyKind, EnemySpawn, FightDef, TrapDef } from '../../campaign/contract';
import type { MatId } from '../types';
import { gate, wallX, wallZ } from './parts';
import type { Zone } from './zone';

export interface CoverDef {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  mat?: MatId;
}

export interface RaisedDef {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  /** Which side its steps come down on: toward -Z 's', +Z 'n', +X 'l', -X 'r'. */
  steps: 's' | 'n' | 'l' | 'r';
  mat?: MatId;
}

export interface ArenaSpawn {
  kind: EnemyKind;
  x: number;
  z: number;
  /** Facing (0 = toward the door the runner comes in by). */
  yaw?: number;
  elite?: boolean;
  asleep?: boolean;
  wake?: number;
  /** Stands on this raised part. */
  on?: string;
  // ch1b: passed through to the contract's EnemySpawn (perfected on hard; only on harder difficulties)
  hardElite?: boolean;
  from?: EnemySpawn['from'];
}

export interface ArenaOpts {
  /** The fight's id. */
  fight: string;
  /** Inner width (across) and depth (along). */
  w: number;
  d: number;
  wallH?: number;
  wallT?: number;
  /** Door widths (default 5 and 5). */
  entryW?: number;
  exitW?: number;
  doorH?: number;
  /** The level event that raises the exit gate (e.g. 'goals-done'); omitted: the way out is open. */
  exitGate?: string;
  cover?: CoverDef[];
  raised?: RaisedDef[];
  waves: { spawns: ArenaSpawn[]; when?: number; delay?: number }[];
  /** false: the enemies are simply there (no trigger, no barriers). */
  trigger?: boolean;
  floorMat?: MatId;
  wallMat?: MatId;
  /** The bot's line through the court, from its centre: [x, z, action?, radius?]. Default: straight through. */
  line?: [number, number, string?, number?][];
  /** No checkpoint outside the door (the zone places its own). */
  noCheckpoint?: boolean;
  /** Leave the walls and floor bare (the zone dresses the court itself). */
  plain?: boolean;
}

export interface Arena {
  /** Centre of the court and its floor height (unrolled). */
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  /** Inside faces of the near and far walls. */
  z0: number;
  z1: number;
  wallH: number;
  fight: FightDef;
  /** A point inside the court, from its centre. */
  at(x: number, z: number, up?: number): [number, number, number];
}

const STEP = 0.3;

export function arena(zn: Zone, o: ArenaOpts): Arena {
  const b = zn.b,
    y = zn.y,
    cx = zn.x;
  const t = o.wallT ?? 1,
    H = o.wallH ?? 7,
    doorH = o.doorH ?? 4;
  const entryW = o.entryW ?? 5,
    exitW = o.exitW ?? 5;
  const zs = zn.z; // outer face of the near wall
  const z0 = zs + t,
    z1 = z0 + o.d,
    cz = (z0 + z1) / 2;
  const x0 = cx - o.w / 2,
    x1 = cx + o.w / 2;
  const floorMat = o.floorMat ?? 'base',
    wallMat = o.wallMat ?? 'base';
  const at = (px: number, pz: number, up = 0): [number, number, number] => [cx + px, y + up, cz + pz];

  if (!o.noCheckpoint) zn.checkpoint(zs - 3);
  // the floor runs under the walls; the walls stand on it
  b.plat(cx, y, cz, o.w + 2 * t, o.d + 2 * t, { mat: floorMat });
  wallX(zn, x0 - t, x1 + t, zs + t / 2, y, H, t, [{ c: cx, w: entryW, h: doorH }], { mat: wallMat });
  wallX(zn, x0 - t, x1 + t, z1 + t / 2, y, H, t, [{ c: cx, w: exitW, h: doorH }], { mat: wallMat });
  wallZ(zn, x0 - t / 2, z0, z1, y, H, t, [], { mat: wallMat });
  wallZ(zn, x1 + t / 2, z0, z1, y, H, t, [], { mat: wallMat });
  // copings, and a lit keystone over each door
  for (const zz of [zs + t / 2, z1 + t / 2]) {
    b.decor('box', [cx, y + H + 0.2, zz], [o.w + 2 * t + 0.5, 0.4, t + 0.5], 'dark');
    b.decor('box', [cx, y + doorH + 0.25, zz], [1.1, 0.5, t + 0.16], 'accent', { glow: 0.8 });
  }
  for (const xx of [x0 - t / 2, x1 + t / 2])
    b.decor('box', [xx, y + H + 0.2, cz], [t + 0.5, 0.4, o.d - 0.5], 'dark');
  if (o.exitGate) gate(zn, cx, y, z1 + t / 2, exitW, doorH, 'z', o.exitGate);
  if (o.plain !== true) dressCourt(zn, cx, cz, y, o.w, o.d, H, entryW, exitW, doorH);

  const obstacles: { p: [number, number, number]; s: [number, number, number] }[] = [];
  for (const c of o.cover ?? []) {
    b.solid({ p: [cx + c.x, y + c.h / 2, cz + c.z], s: [c.w, c.h, c.d], mat: c.mat ?? 'alt' });
    b.decor('box', [cx + c.x, y + c.h + 0.06, cz + c.z], [c.w + 0.2, 0.12, c.d + 0.2], 'dark');
    obstacles.push({ p: [cx + c.x, y + c.h / 2, cz + c.z], s: [c.w, c.h, c.d] });
  }

  const inset = 0.5;
  const floors: FightDef['floors'] = [
    {
      id: 'court',
      y,
      poly: [
        [x0 + inset, z0 + inset],
        [x0 + inset, z1 - inset],
        [x1 - inset, z1 - inset],
        [x1 - inset, z0 + inset],
      ],
    },
  ];
  const links: NonNullable<FightDef['links']> = [];
  const raisedY = new Map<string, number>();
  for (const r of o.raised ?? []) {
    const rx = cx + r.x,
      rz = cz + r.z,
      top = y + r.h;
    raisedY.set(r.id, top);
    b.solid({ p: [rx, y + r.h / 2, rz], s: [r.w, r.h, r.d], mat: r.mat ?? floorMat });
    obstacles.push({ p: [rx, y + r.h / 2, rz], s: [r.w, r.h, r.d] });
    // steps down one side, as blocks (each a stride high)
    const n = Math.ceil(r.h / STEP - 1e-6);
    const along = r.steps === 's' || r.steps === 'n';
    const sgn = r.steps === 'n' || r.steps === 'l' ? 1 : -1;
    const sw = Math.min(3, along ? r.w : r.d);
    for (let i = 0; i < n - 1; i++) {
      const sh = r.h - (i + 1) * (r.h / n);
      const off = (along ? r.d : r.w) / 2 + (i + 0.5) * 0.45;
      b.solid({
        p: along ? [rx, y + sh / 2, rz + sgn * off] : [rx + sgn * off, y + sh / 2, rz],
        s: along ? [sw, sh, 0.45] : [0.45, sh, sw],
        mat: r.mat ?? floorMat,
      });
    }
    const run = (along ? r.d : r.w) / 2 + (n - 1) * 0.45;
    const foot: [number, number, number] = along
      ? [rx, y, rz + sgn * (run + 0.9)]
      : [rx + sgn * (run + 0.9), y, rz];
    const head: [number, number, number] = along
      ? [rx, top, rz + sgn * ((along ? r.d : r.w) / 2 - 0.8)]
      : [rx + sgn * (r.w / 2 - 0.8), top, rz];
    const fid = r.id;
    const hx = r.w / 2 - 0.3,
      hz = r.d / 2 - 0.3;
    floors.push({
      id: fid,
      y: top,
      poly: [
        [rx - hx, rz - hz],
        [rx - hx, rz + hz],
        [rx + hx, rz + hz],
        [rx + hx, rz - hz],
      ],
    });
    links.push({ from: 'court', to: fid, a: foot, b: head }, { from: fid, to: 'court', a: head, b: foot });
  }

  const spawn = (s: ArenaSpawn): EnemySpawn => ({
    kind: s.kind,
    p: [cx + s.x, s.on ? (raisedY.get(s.on) ?? y) : y, cz + s.z],
    yaw: s.yaw ?? 0,
    ...(s.elite ? { elite: true } : {}),
    ...(s.asleep ? { asleep: true } : {}),
    ...(s.wake !== undefined ? { wake: s.wake } : {}),
    ...(s.hardElite ? { hardElite: true } : {}), // ch1b:
    ...(s.from ? { from: s.from } : {}), // ch1b:
  });
  const fight: FightDef = {
    id: o.fight,
    floors,
    waves: o.waves.map((w) => ({
      spawns: w.spawns.map(spawn),
      ...(w.when !== undefined ? { when: w.when } : {}),
      ...(w.delay !== undefined ? { delay: w.delay } : {}),
    })),
  };
  if (links.length) fight.links = links;
  if (obstacles.length) fight.obstacles = obstacles;
  if (o.trigger !== false) {
    fight.trigger = { p: [cx, y + 2.5, z0 + 3], s: [Math.min(o.w, entryW + 8), 5, 6] };
    fight.barriers = [
      { p: [cx, y + doorH / 2, zs + t / 2], s: [entryW, doorH, t] },
      { p: [cx, y + doorH / 2, z1 + t / 2], s: [exitW, doorH, t] },
    ];
  }
  zn.fight(fight);

  // the bot's line: in by the door, through the court, out by the far door
  zn.at(cx, y, zs - 1);
  for (const p of o.line ?? [[0, 0]]) zn.at(cx + p[0], y, cz + p[1], p[2], p[3]);
  zn.at(cx, y, z1 + t + 0.6);
  zn.z = z1 + t;
  return { x: cx, y, z: cz, w: o.w, d: o.d, z0, z1, wallH: H, fight, at };
}

export interface DropTrapOpts {
  id: string;
  /** Where it hangs, from the court's centre, and how high above the floor. */
  x: number;
  z: number;
  height?: number;
  /** Radius of what falls. */
  r?: number;
  /** Where its chain is tied off (the thing to cut), from the court's centre. */
  tie: [number, number];
}

/**
 * A trap to drop: a great bronze lamp hung over the court from a beam between two posts. Its
 * chain runs to a cleat on a post near a wall; cut the chain there and, after a beat, it falls.
 * What is left lies where it landed as new cover.
 */
export function trapDrop(zn: Zone, a: Arena, o: DropTrapOpts): TrapDef {
  const b = zn.b;
  const height = o.height ?? 6.2,
    r = o.r ?? 2.2;
  const [x, , z] = a.at(o.x, o.z);
  const y = a.y;
  const event = `trap-${o.id}`;
  // the frame it hangs from: two posts at the court's side walls and a beam between them
  const beamY = y + height + 1.6;
  for (const sx of [-1, 1]) {
    const px = a.x + sx * (a.w / 2 - 0.35);
    b.decor('box', [px, y + beamY / 2 - y / 2, z], [0.7, beamY - y, 0.7], 'dark');
  }
  b.decor('box', [a.x, beamY + 0.25, z], [a.w, 0.5, 0.6], 'dark');
  b.decor('box', [x, (beamY + y + height + 0.9) / 2, z], [0.1, beamY - (y + height + 0.9), 0.1], 'dark');
  // the lamp: a structure that drops when its chain is cut, and stays where it lands
  b.entity({
    type: 'structure',
    id: event,
    on: event,
    p: [x, y + height, z],
    warn: 0.75,
    steps: [{ t: 0.5, move: [0, -(height - 0.45), 0], ease: 'in' }],
    parts: [
      { p: [0, 0, 0], s: [r * 2, 0.5, 0.7], mat: 'dark' },
      { p: [0, 0, 0], s: [0.7, 0.52, r * 2], mat: 'dark' },
      { p: [r - 0.3, 0.1, 0], s: [0.9, 0.9, 0.9], mat: 'accent' },
      { p: [-r + 0.3, 0.1, 0], s: [0.9, 0.9, 0.9], mat: 'accent' },
      { p: [0, 0.1, r - 0.3], s: [0.9, 0.9, 0.9], mat: 'accent' },
      { p: [0, 0.1, -r + 0.3], s: [0.9, 0.9, 0.9], mat: 'accent' },
      { p: [0, 0.55, 0], s: [1.1, 0.7, 1.1], mat: 'alt' },
    ],
  });
  // the tie-off: a cleat post with the chain running up from it (cut it at head height)
  const [tx, , tz] = a.at(o.tie[0], o.tie[1]);
  b.decor('box', [tx, y + 0.5, tz], [0.5, 1, 0.5], 'dark');
  b.breakable('chain', tx, y + 2.4, tz, { id: `${event}-chain`, fires: event });
  b.decor('box', [tx, y + 0.02, tz], [1.6, 0.04, 1.6], 'accent', { glow: 0.7 });
  const trap: TrapDef = {
    id: o.id,
    kind: 'drop',
    event,
    delay: 0.75 + 0.5,
    area: { p: [x, y + 1.2, z], s: [r * 2 + 1, 2.4, r * 2 + 1] },
  };
  (a.fight.traps ??= []).push(trap);
  return trap;
}

export interface ToppleTrapOpts {
  id: string;
  /** Where the column stands, from the court's centre. */
  x: number;
  z: number;
  /** Which way it falls: along +X 'l', -X 'r', +Z 'n', -Z 's'. */
  fall: 'l' | 'r' | 'n' | 's';
  h?: number;
  w?: number;
}

/**
 * A trap to topple: a tall free-standing column held by a timber prop. Break the prop (the blade,
 * or shoulder it) and the column goes over, away from the prop, along `fall`. It lies where it
 * lands as a low wall.
 */
export function trapTopple(zn: Zone, a: Arena, o: ToppleTrapOpts): TrapDef {
  const b = zn.b;
  const h = o.h ?? 6,
    w = o.w ?? 1.1;
  const [x, , z] = a.at(o.x, o.z);
  const y = a.y;
  const event = `trap-${o.id}`;
  const dx = o.fall === 'l' ? 1 : o.fall === 'r' ? -1 : 0,
    dz = o.fall === 'n' ? 1 : o.fall === 's' ? -1 : 0;
  // the pivot is the foot's edge on the side it falls to; it turns a quarter about the axis across the fall
  const px = x + (dx * w) / 2,
    pz = z + (dz * w) / 2;
  b.entity({
    type: 'structure',
    id: event,
    on: event,
    p: [px, y, pz],
    warn: 0.75,
    // (turning +90° about +X carries +Y to +Z; about +Z it carries +Y to -X)
    steps: [{ t: 0.7, rot: [dz, 0, -dx, 90], ease: 'in' }],
    parts: [
      { p: [(-dx * w) / 2, h / 2, (-dz * w) / 2], s: [w, h, w], mat: 'base' },
      { p: [(-dx * w) / 2, h + 0.2, (-dz * w) / 2], s: [w + 0.4, 0.4, w + 0.4], mat: 'dark' },
    ],
  });
  b.decor('box', [x, y + 0.02, z], [w + 0.9, 0.04, w + 0.9], 'dark');
  // the prop, on the side away from the fall
  b.breakable('barrier', x - dx * (w / 2 + 0.75), y, z - dz * (w / 2 + 0.75), {
    id: `${event}-prop`,
    ground: y,
    yaw: dx ? Math.PI / 2 : 0,
    fires: event,
  });
  const trap: TrapDef = {
    id: o.id,
    kind: 'topple',
    event,
    delay: 0.75 + 0.7,
    area: {
      p: [x + dx * (h / 2 + w / 2), y + 1, z + dz * (h / 2 + w / 2)],
      s: [dx ? h : w + 1.4, 2, dz ? h : w + 1.4],
    },
  };
  (a.fight.traps ??= []).push(trap);
  return trap;
}

/**
 * A court's standing dress: a blind arcade round the inside of its walls (pilasters, arch heads,
 * a string course), banners between them, a paved border and a middle band on the floor, and
 * corner stones. Decoration only, all of it tight against the walls or flat on the floor.
 */
function dressCourt(
  zn: Zone,
  cx: number,
  cz: number,
  y: number,
  w: number,
  d: number,
  H: number,
  entryW: number,
  exitW: number,
  doorH: number,
) {
  const b = zn.b;
  const x0 = cx - w / 2,
    x1 = cx + w / 2,
    z0 = cz - d / 2,
    z1 = cz + d / 2;
  const archH = Math.min(H - 1.6, 4.8);
  // the side walls: a pilaster every bay, an arch head between, a banner in every other bay
  const bays = Math.max(2, Math.round(d / 5));
  const bay = d / bays;
  for (const side of [-1, 1]) {
    const wx = side < 0 ? x0 : x1;
    for (let i = 0; i <= bays; i++) {
      const z = z0 + i * bay;
      b.decor('box', [wx - side * 0.16, y + archH / 2, z], [0.32, archH, 0.7], 'base');
      b.decor('box', [wx - side * 0.2, y + 0.2, z], [0.44, 0.4, 0.95], 'dark');
      b.decor('box', [wx - side * 0.2, y + archH + 0.12, z], [0.44, 0.24, 0.95], 'dark');
      if (i === bays) break;
      // the arch head: a lintel and two haunches
      b.decor('box', [wx - side * 0.12, y + archH + 0.6, z + bay / 2], [0.24, 0.7, bay - 0.7], 'base');
      for (const e of [-1, 1])
        b.decor(
          'box',
          [wx - side * 0.11, y + archH - 0.1, z + bay / 2 + e * (bay / 2 - 0.85)],
          [0.22, 0.7, 1],
          'base',
        );
      // recessed panel behind the arch, a banner in every other bay
      b.decor(
        'box',
        [wx - side * 0.03, y + archH / 2 + 0.2, z + bay / 2],
        [0.06, archH - 0.9, bay - 1.5],
        'alt',
      );
      if (i % 2 === 0) {
        b.decor(
          'box',
          [wx - side * 0.1, y + archH - 1.5, z + bay / 2],
          [0.05, 2.6, 1.3],
          i % 4 === 0 ? 'glass' : 'accent',
          {
            glow: i % 4 === 0 ? undefined : 0.15,
          },
        );
        b.decor('box', [wx - side * 0.12, y + archH - 0.15, z + bay / 2], [0.08, 0.1, 1.6], 'dark');
      }
    }
    b.decor('box', [wx - side * 0.14, y + archH + 1.1, cz], [0.28, 0.22, d], 'dark');
  }
  // the end walls: pilasters either side of each door, and a string course
  for (const [wz, dw, sgn] of [
    [z0, entryW, 1],
    [z1, exitW, -1],
  ] as const) {
    for (const e of [-1, 1]) {
      b.decor(
        'box',
        [cx + e * (dw / 2 + 0.55), y + (doorH + 0.8) / 2, wz + sgn * 0.16],
        [0.8, doorH + 0.8, 0.32],
        'base',
      );
      b.decor('box', [cx + e * (dw / 2 + 0.55), y + doorH + 0.95, wz + sgn * 0.2], [1.05, 0.3, 0.44], 'dark');
      const span = w / 2 - dw / 2 - 1.2;
      const n = Math.max(1, Math.round(span / 5));
      for (let i = 1; i <= n; i++) {
        const px = cx + e * (dw / 2 + 1.2 + (span * i) / n);
        b.decor('box', [px - e * 0.4, y + archH / 2, wz + sgn * 0.16], [0.7, archH, 0.32], 'base');
        b.decor('box', [px - e * 0.4, y + archH + 0.12, wz + sgn * 0.2], [0.95, 0.24, 0.44], 'dark');
      }
    }
    b.decor('box', [cx, y + archH + 1.1, wz + sgn * 0.14], [w, 0.22, 0.28], 'dark');
  }
  // the floor: a paved border, a band across the middle, corner stones
  const m = 2.2;
  for (const sz of [-1, 1])
    b.decor('box', [cx, y + 0.015, cz + sz * (d / 2 - m)], [w - 2 * m, 0.03, 0.5], 'alt');
  for (const sx of [-1, 1])
    b.decor('box', [cx + sx * (w / 2 - m), y + 0.015, cz], [0.5, 0.03, d - 2 * m + 0.5], 'alt');
  b.decor('box', [cx, y + 0.012, cz], [w - 2 * m - 0.5, 0.024, 0.3], 'dark');
  b.decor('box', [cx, y + 0.012, cz], [0.3, 0.024, d - 2 * m - 0.5], 'dark');
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      b.decor('box', [cx + sx * (w / 2 - 0.9), y + 0.5, cz + sz * (d / 2 - 0.9)], [1.2, 1, 1.2], 'base');
      b.decor('orb', [cx + sx * (w / 2 - 0.9), y + 1.45, cz + sz * (d / 2 - 0.9)], [1.3, 1.1, 1.3], 'glass');
    }
}
