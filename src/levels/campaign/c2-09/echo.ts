/**
 * 2-9 ARCHIVE OF THE FIRST RUNNER — the memory rooms.
 *
 * Each room replays one of Voss's runs: his echo (a pillar of light) runs a route over a dark pit,
 * and the route's stones rise into place just ahead of him and sink again a few seconds after he has
 * passed. Keep pace and the way is there; fall behind and it is gone, and the room starts over (its
 * stones and its echo are rides: a respawn puts them back to wait for the start again).
 *
 * All of it is a pure function of the level clock from the moment the runner crosses the start
 * line: each stone is a ping-pong mover held below by a negative phase, so it rises exactly when the
 * echo is `LEAD` seconds away and stays up for `LEAD + AFTER` seconds.
 */
import type { Vec3Tuple } from '../../../core/math';
import type { Pt, Zone } from '../../kit/zone';

/** Seconds a stone is up before the echo reaches it, and after it has gone. */
export const LEAD = 3.4;
export const AFTER = 4.2;
const SINK = 7;
const RISE_SPEED = 14;

export interface EchoStone {
  x: number;
  y: number;
  z: number;
  w?: number;
  d?: number;
}

export interface EchoRoom {
  /** The level event the start line fires. */
  go: string;
  /** Seconds from the start line to the echo reaching the end landing. */
  finish: number;
}

/**
 * A memory room from the cursor along +Z: a start landing with the start line, then `stones`
 * (positions relative to the cursor: x across, y up from the landing, z along), then the end landing.
 * The echo runs at `speed` m/s. `beat`: an alcove off the end landing that seals as the echo arrives
 * (reach it first and it fires `beat`). `side`: a stone off the route (shown with the others).
 */
export function echoRoom(
  zn: Zone,
  id: string,
  o: {
    stones: EchoStone[];
    speed?: number;
    beat?: string;
    side?: EchoStone;
    w?: number;
    fork?: { at: number; pts: Pt[] };
  },
): EchoRoom {
  const b = zn.b;
  const speed = o.speed ?? 9.5;
  const W = o.w ?? 22;
  const x0 = zn.x,
    y0 = zn.y,
    zs = zn.z;
  const go = `${id}-go`;
  // the start landing
  b.plat(x0, y0, zs + 4, 12, 8, { mat: 'base' });
  zn.checkpoint(zs + 6);
  b.trigger([x0, y0 + 1.5, zs + 7], [12, 3, 1.2], go);
  b.decor('box', [x0, y0 + 0.03, zs + 7.4], [12, 0.06, 0.3], 'accent', { glow: 0.9 });
  const zr = zs + 8;
  // the route, for the echo
  const pts: Vec3Tuple[] = [[x0, y0 + 0.95, zs + 6]];
  for (const s of o.stones) pts.push([x0 + s.x, y0 + s.y + 0.95, zr + s.z]);
  const last = o.stones[o.stones.length - 1];
  const zEnd = zr + last.z + (last.d ?? 9) / 2 + 3.2;
  const yEnd = y0 + last.y;
  pts.push([x0, yEnd + 0.95, zEnd + 2]);
  const along: number[] = [0];
  for (let i = 1; i < pts.length; i++)
    along.push(
      along[i - 1] +
        Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]),
    );
  const finish = along[along.length - 1] / speed;
  // the stones
  const stone = (s: EchoStone, at: number) => {
    const p: Vec3Tuple = [x0 + s.x, y0 + s.y - 0.5, zr + s.z];
    const delay = Math.max(0, at - LEAD);
    b.entity({
      type: 'mover',
      id: zn.uid(`${id}-stone`),
      s: [s.w ?? 5, 1, s.d ?? 9],
      path: [[p[0], p[1] - SINK, p[2]], p],
      speed: RISE_SPEED,
      mode: 'pingpong',
      on: go,
      phase: -delay,
      pause: at - delay + AFTER,
      rest: 900,
      mat: 'glass',
      ride: true,
    });
  };
  o.stones.forEach((s, i) => stone(s, along[i + 1] / speed));
  if (o.side) {
    // shown for as long as the stone before it is: the echo looks across at it as he goes by
    const k = Math.max(1, Math.floor(o.stones.length / 2));
    stone(o.side, along[k] / speed + 1.2);
  }
  // the echo: a linear loop (constant pace, matching the stones), sinking into the end landing and
  // coming back under the pit to run again
  const endP = pts[pts.length - 1];
  b.entity({
    type: 'mover',
    id: zn.uid(`${id}-echo`),
    s: [0.6, 1.8, 0.6],
    path: [...pts, [endP[0], endP[1] - 6, endP[2]], [pts[0][0], pts[0][1] - 6, pts[0][2]]],
    speed,
    mode: 'loop',
    on: go,
    ghost: true,
    mat: 'accent',
    ride: true,
  });
  // the end landing (a checkpoint of its own: the rooms are long)
  b.plat(x0, yEnd, zEnd + 5, 12, 10, { mat: 'base' });
  zn.checkpoint(zEnd + 3);
  if (o.beat) {
    // the alcove: open until the echo arrives, then a block rises and seals it
    const ax = x0 + 7.6,
      az = zEnd + 5;
    b.plat(ax, yEnd, az, 3.2, 4, { mat: 'alt' });
    b.trigger([ax, yEnd + 1.5, az], [2.6, 3, 3.4], o.beat);
    b.entity({
      type: 'mover',
      id: zn.uid(`${id}-seal`),
      s: [3, 2.6, 3.8],
      path: [
        [ax, yEnd - 3, az],
        [ax, yEnd + 1.3, az],
      ],
      speed: RISE_SPEED,
      mode: 'pingpong',
      on: go,
      phase: -finish,
      pause: 900,
      rest: 900,
      mat: 'accent',
      ride: true,
    });
  }
  // the pit's walls, dark stone with lit seams
  const len = zEnd - zs + 10;
  for (const sx of [-1, 1]) {
    b.decor('box', [x0 + sx * (W / 2 + 0.5), y0 + 3, zs + len / 2], [1, 10, len], 'dark');
    for (let z = zs + 4; z < zs + len; z += 6)
      b.decor('box', [x0 + sx * (W / 2), y0 + 2.4, z], [0.08, 0.08, 4], 'glass', { glow: 0.6 });
  }
  // the bot's way: a jump off the start line's edge, then each stone (landing on it, jumping from its
  // far edge towards the next), then the end landing
  const route: { x: number; y: number; z: number; d: number }[] = [
    { x: 0, y: 0, z: 4 - 8, d: 8 },
    ...o.stones.map((s) => ({ x: s.x, y: s.y, z: s.z, d: s.d ?? 9 })),
    { x: 0, y: last.y, z: zEnd - zr + 5, d: 10 },
  ];
  const steps: (() => void)[] = [];
  for (let i = 0; i < route.length - 1; i++) {
    const a = route[i],
      n = route[i + 1];
    const k = a.d / 2 - 1.4;
    const t = k / Math.max(0.001, n.z - a.z);
    steps.push(() => zn.at(x0 + a.x + (n.x - a.x) * t, y0 + a.y, zr + a.z + k, 'j+line', 0.6));
  }
  steps.push(() => zn.at(x0, yEnd, zEnd + 8, undefined, 1.2));
  // the shard route forks off on stone `fork.at` (before its take-off) and rejoins on the end landing
  const cut = o.fork ? o.fork.at + 1 : steps.length;
  for (let i = 0; i < cut; i++) steps[i]();
  if (o.fork) zn.alternative(o.fork.pts, () => steps.slice(cut).forEach((f) => f()));
  zn.y = yEnd;
  zn.z = zEnd + 10;
  return { go, finish };
}
