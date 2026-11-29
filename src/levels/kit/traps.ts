/**
 * ch1b: traps the runner sets off, and floor hazards on a cycle, for any fight (docs/campaign/03:
 * 1-8 Lockdown's blast barrels, drop crane and floor grates; sparking floor panels).
 *
 * Each trap is built from ordinary level data: a breakable that fires the trap's level event when it
 * is cut (a fuel drum, a crane's brake chain, a steam valve's pull chain), the moving part that shows
 * it going off (an entity started by the same event), and a contract `TrapDef` the combat simulation
 * springs `delay` seconds later on every enemy in its area. A trap belongs to every fight passed in
 * (a survival's waves share the room's traps); it goes off once per attempt.
 *
 * Positions are absolute, in the zone's unrolled space. Deterministic: no random choices at all.
 */
import type { FightDef, SparkDef, TrapDef } from '../../campaign/contract';
import type { Vec3Tuple } from '../../core/math';
import type { Zone } from './zone';

/** Every trap waits at least this long after it is set off (the contract's fairness floor). */
const FUSE = 0.8;

function addTrap(fights: FightDef[], t: TrapDef) {
  for (const f of fights) (f.traps ??= []).push(t);
  return t;
}

/**
 * Blast drums: a fuel drum (the charge: cut it and it blows after a short hiss) in a rack of plain
 * barrels, with a scorched floor ring. Everything within `r` of the drum takes the blast.
 */
export function blastDrums(
  zn: Zone,
  fights: FightDef[],
  o: { id: string; x: number; y: number; z: number; r?: number; yaw?: number },
): TrapDef {
  const b = zn.b,
    r = o.r ?? 3.4;
  const event = `trap-${o.id}`;
  b.breakable('blastBarrel', o.x, o.y, o.z, { id: `${event}-drum`, fires: event, ground: o.y });
  // the rack: two plain barrels behind it, a timber chock, a hazard stripe on the floor round it
  const yaw = o.yaw ?? 0;
  const ux = Math.cos(yaw),
    uz = -Math.sin(yaw);
  for (const k of [-1, 1])
    b.breakable('barrel', o.x + ux * 0.85 * k - uz * 0.55, o.y, o.z + uz * 0.85 * k + ux * 0.55, {
      ground: o.y,
      yaw: yaw + k * 0.3,
    });
  b.decor('box', [o.x - uz * 0.95, o.y + 0.12, o.z + ux * 0.95], [2.6, 0.24, 0.3], 'dark', {
    r: [0, yaw, 0],
  });
  b.decor('ring', [o.x, o.y + 0.012, o.z], [1.25, 0.02, 1.25], 'hazard', { glow: 0.35 });
  // the blast's flash: a column that leaps out of the drum and sinks back (no collision)
  b.entity({
    type: 'mover',
    on: event,
    ghost: true,
    s: [1.2, 3.2, 1.2],
    path: [
      [o.x, o.y - 1.7, o.z],
      [o.x, o.y + 1.4, o.z],
    ],
    speed: 6,
    // (a negative head start holds it back until the fuse has burnt)
    phase: -FUSE,
    pause: 0.25,
    rest: 9999,
    mat: 'hazard',
  });
  return addTrap(fights, {
    id: o.id,
    kind: 'blast',
    event,
    delay: FUSE,
    area: { p: [o.x, o.y + 1.2, o.z], s: [r * 2, 2.6, r * 2] },
  });
}

/**
 * A drop crane: a trolley on a gantry beam carrying a load of ingots on a chain, high over the
 * floor. Its brake chain is cut at a post (`tie`); the load falls and stays where it lands as cover.
 */
export function craneDrop(
  zn: Zone,
  fights: FightDef[],
  o: {
    id: string;
    x: number;
    y: number;
    z: number;
    height: number;
    /** The beam it runs on: along x ('x') or z ('z'), from `from` to `to`. */
    beam: { axis: 'x' | 'z'; from: number; to: number; y: number };
    tie: Vec3Tuple;
    w?: number;
  },
): TrapDef {
  const b = zn.b,
    w = o.w ?? 2.6,
    y = o.y;
  const event = `trap-${o.id}`;
  const bm = o.beam;
  // the gantry beam and the trolley
  if (bm.axis === 'x') {
    b.decor('box', [(bm.from + bm.to) / 2, bm.y, o.z], [Math.abs(bm.to - bm.from), 0.7, 0.5], 'dark');
    b.decor('box', [(bm.from + bm.to) / 2, bm.y - 0.42, o.z], [Math.abs(bm.to - bm.from), 0.14, 0.9], 'dark');
  } else {
    b.decor('box', [o.x, bm.y, (bm.from + bm.to) / 2], [0.5, 0.7, Math.abs(bm.to - bm.from)], 'dark');
    b.decor('box', [o.x, bm.y - 0.42, (bm.from + bm.to) / 2], [0.9, 0.14, Math.abs(bm.to - bm.from)], 'dark');
  }
  b.decor('box', [o.x, bm.y - 0.75, o.z], [1.4, 0.6, 1.4], 'alt');
  b.decor('box', [o.x, bm.y - 1.1, o.z], [0.5, 0.25, 0.5], 'accent', { glow: 0.4 });
  const top = y + o.height + 0.6;
  b.decor('box', [o.x, (bm.y - 1.2 + top) / 2, o.z], [0.12, bm.y - 1.2 - top, 0.12], 'dark');
  // the load: ingots in a timber cradle, slung under a hook; it drops when the brake goes
  b.entity({
    type: 'structure',
    id: event,
    on: event,
    p: [o.x, y + o.height, o.z],
    warn: FUSE,
    steps: [{ t: 0.55, move: [0, -(o.height - 0.45), 0], ease: 'in' }],
    // (one block that lands flat: it is cover afterwards, low enough to vault, nothing to snag on)
    parts: [
      { p: [0, 0, 0], s: [w, 0.9, w * 0.8], mat: 'dark' },
      { p: [0, 0.5, 0], s: [w * 0.8, 0.1, w * 0.62], mat: 'accent' },
    ],
  });
  // the brake: a post with its chain running up from it, cut at head height
  const [tx, ty, tz] = o.tie;
  b.decor('box', [tx, ty + 0.55, tz], [0.5, 1.1, 0.5], 'dark');
  b.decor('box', [tx, ty + 1.15, tz], [0.7, 0.12, 0.7], 'accent', { glow: 0.5 });
  b.breakable('chain', tx, ty + 2.45, tz, { id: `${event}-chain`, fires: event });
  b.decor('box', [tx, ty + 0.015, tz], [1.5, 0.03, 1.5], 'hazard', { glow: 0.3 });
  b.decor('box', [o.x, y + 0.012, o.z], [w + 0.8, 0.024, w * 0.8 + 0.8], 'hazard', { glow: 0.2 });
  return addTrap(fights, {
    id: o.id,
    kind: 'crane',
    event,
    delay: FUSE + 0.55,
    area: { p: [o.x, y + 1.2, o.z], s: [w + 1, 2.4, w * 0.8 + 1] },
  });
}

/**
 * A steam grate: an iron grating flush with the floor over a steam main. Its valve is a pull chain
 * on a post nearby; cut it and, after a hiss, a column of steam blasts up through the grate and
 * scalds whatever stands on it. The grate itself stays a floor.
 */
export function steamGrate(
  zn: Zone,
  fights: FightDef[],
  o: { id: string; x: number; y: number; z: number; w: number; d: number; valve: Vec3Tuple; damage?: number },
): TrapDef {
  const b = zn.b,
    { x, y, z, w, d } = o;
  const event = `trap-${o.id}`;
  // the grating: a frame and bars over a dark well (decoration on the floor)
  b.decor('box', [x, y + 0.008, z], [w, 0.016, d], 'dark');
  for (const e of [-1, 1]) {
    b.decor('box', [x + (e * (w - 0.2)) / 2, y + 0.03, z], [0.2, 0.06, d], 'alt');
    b.decor('box', [x, y + 0.03, z + (e * (d - 0.2)) / 2], [w, 0.06, 0.2], 'alt');
  }
  const n = Math.max(3, Math.round(w / 0.45));
  for (let i = 1; i < n; i++)
    b.decor('box', [x - w / 2 + (i * w) / n, y + 0.025, z], [0.07, 0.05, d - 0.3], 'alt');
  // the valve post and its pull chain
  const [vx, vy, vz] = o.valve;
  b.decor('box', [vx, vy + 0.6, vz], [0.45, 1.2, 0.45], 'dark');
  b.decor('ring', [vx, vy + 1.3, vz], [0.7, 0.12, 0.7], 'accent', { glow: 0.5, r: [Math.PI / 2, 0, 0] });
  b.breakable('chain', vx, vy + 2.45, vz, { id: `${event}-chain`, fires: event });
  b.decor('box', [vx, vy + 0.015, vz], [1.3, 0.03, 1.3], 'hazard', { glow: 0.3 });
  // the steam: a pale column that rises through the grate and sinks back (no collision)
  b.entity({
    type: 'mover',
    on: event,
    ghost: true,
    s: [w - 0.4, 4.2, d - 0.4],
    path: [
      [x, y - 2.3, z],
      [x, y + 2.1, z],
    ],
    speed: 7,
    phase: -FUSE,
    pause: 1.2,
    rest: 9999,
    mat: 'glass',
  });
  return addTrap(fights, {
    id: o.id,
    kind: 'steam',
    event,
    delay: FUSE + 0.4,
    area: { p: [x, y + 1.1, z], s: [w + 0.6, 2.2, d + 0.6] },
    ...(o.damage !== undefined ? { damage: o.damage } : {}),
  });
}

/**
 * A sparking floor panel: a copper plate set in the floor over a live main. On a cycle it rises a
 * finger's width out of its frame, glowing as it comes (the warning), sparks while it stands proud
 * and sinks back. While it is up it costs a runner on it a pip and stings enemies on it.
 */
export function sparkPanel(
  zn: Zone,
  o: {
    id: string;
    x: number;
    y: number;
    z: number;
    w: number;
    d: number;
    live?: number;
    rest?: number;
    phase?: number;
  },
): SparkDef {
  const b = zn.b,
    { x, y, z, w, d } = o;
  const entity = zn.uid('spark');
  // the frame, flush with the floor
  for (const e of [-1, 1]) {
    b.decor('box', [x + (e * (w + 0.15)) / 2, y + 0.02, z], [0.15, 0.04, d + 0.3], 'dark');
    b.decor('box', [x, y + 0.02, z + (e * (d + 0.15)) / 2], [w, 0.04, 0.15], 'dark');
  }
  b.decor('box', [x, y + 0.006, z], [w, 0.012, d], 'alt');
  // the plate: comes up 0.34 m over 0.75 s (the warning), stands proud while live, goes back
  b.entity({
    type: 'mover',
    id: entity,
    ghost: true,
    s: [w - 0.08, 0.3, d - 0.08],
    path: [
      [x, y - 0.3, z],
      [x, y + 0.04, z],
    ],
    speed: 0.34 / 0.75,
    pause: o.live ?? 1.6,
    rest: o.rest ?? 3.2,
    phase: o.phase ?? 0,
    mat: 'accent',
  });
  const def: SparkDef = { id: o.id, entity, p: [x, y + 0.1, z], s: [w, 0.4, d] };
  (zn.campaign.sparks ??= []).push(def);
  return def;
}
