/**
 * 1-9 THE LONG STAIR — length: the reading rooms developed. Behind the back wall of a reading room
 * (the plaster cracked through), its strongroom: the seal-key kept up on the top shelf of the
 * registers, behind a grille held by two locks.
 *
 * Cut through the plaster, cut the two lock chains on the side walls (the grille drops into its
 * slot), climb the registers' shelves and take the seal-key from its lectern at the top, then back
 * out the way you came. (No guardians in here: the level's fights are on the stair, and every one
 * added late in a level feeds the runner's Evolve, which the later climbs must still allow.)
 *
 * Built off a room whose back wall faces -X (the west reading rooms of the foot and the crown).
 * `back` is the x of that wall's inner face, `z` the room's middle, `y` its floor.
 */
import type { Vec3Tuple } from '../../../core/math';
import type { MatId } from '../../types';
import type { Pt } from '../../kit/zone';
import type { Zone } from '../../kit/zone';
import { CRACK, crackedWall } from '../../kit/parts';
import { lamp, ledgerBlock, lectern } from '../../kit/archive';

export interface Annex {
  /** The line through it, from inside the reading room (before the crack) back to that point. */
  line: Pt[];
  /** The goal id the grille waits on. */
  locks: string;
}

export function annex(
  zn: Zone,
  o: {
    id: string;
    back: number;
    z: number;
    y: number;
    wall: { t: number; h: number; d: number };
    seal: string;
    /** Which way the back wall faces: -X (default; `z` is the lateral middle) or +Z (`z` is then the x of the middle). */
    dir?: 'x-' | 'z+';
    /** The strongroom's width across (default 10). */
    w?: number;
  },
): Annex {
  const { back, z, y } = o;
  // (written for a wall facing -X; facing +Z the outward axis becomes +Z and the lateral one X)
  const turn = o.dir === 'z+';
  const P = (p: Vec3Tuple): Vec3Tuple => (turn ? [p[2], p[1], 2 * back - p[0]] : p);
  const S = (s: Vec3Tuple): Vec3Tuple => (turn ? [s[2], s[1], s[0]] : s);
  const zb = zn.b;
  const b = {
    solid: (d: { p: Vec3Tuple; s: Vec3Tuple; mat: MatId }) => zb.solid({ ...d, p: P(d.p), s: S(d.s) }),
    decor: (sh: 'box' | 'orb', p: Vec3Tuple, sz: Vec3Tuple, mat: MatId, x: { glow?: number } = {}) =>
      zb.decor(sh, P(p), S(sz), mat, x),
    plat: (x: number, yy: number, zz: number, w: number, d: number, op: { h?: number; mat?: MatId }) => {
      const q = P([x, yy, zz]);
      return turn ? zb.plat(q[0], q[1], q[2], d, w, op) : zb.plat(q[0], q[1], q[2], w, d, op);
    },
    breakable: (
      k: 'seal' | 'chain',
      x: number,
      yy: number,
      zz: number,
      op: { id: string; fires?: string },
    ) => {
      const q = P([x, yy, zz]);
      zb.breakable(k, q[0], q[1], q[2], op);
    },
  };
  const block = (x: number, yy: number, zz: number, w: number, h: number, d: number) => {
    const q = P([x, yy, zz]);
    return turn ? ledgerBlock(zn, q[0], q[1], q[2], d, h, w) : ledgerBlock(zn, q[0], q[1], q[2], w, h, d);
  };
  const t = o.wall.t,
    rh = o.wall.h,
    rd = o.wall.d;
  // the reading room's back wall, with the cracked plaster in its middle
  const wx = back - t / 2;
  const side = (rd + 2 * t - CRACK.w) / 2;
  for (const e of [-1, 1])
    b.solid({ p: [wx, y + rh / 2, z + e * (CRACK.w / 2 + side / 2)], s: [t, rh, side], mat: 'base' });
  zn.noSupport.add(
    b.solid({ p: [wx, y + (CRACK.h + rh) / 2, z], s: [t, rh - CRACK.h, CRACK.w], mat: 'base' }),
  );
  {
    const q = P([wx, y, z]);
    if (turn) crackedWall(zn, q[0], q[1], q[2], 'z', 1);
    else crackedWall(zn, q[0], q[1], q[2], 'x', -1);
  }
  // the strongroom: 11 deep, 10 wide, its floor level with the room's
  const D = 11,
    W = o.w ?? 10,
    H = 6.5,
    x1 = back - t,
    x0 = x1 - D,
    cx = (x0 + x1) / 2;
  b.plat(cx, y, z, D, W + 1, { h: 1, mat: 'base' });
  b.solid({ p: [x0 - 0.25, y + H / 2, z], s: [0.5, H, W + 1], mat: 'base' });
  for (const e of [-1, 1])
    b.solid({ p: [cx, y + H / 2, z + e * (W / 2 + 0.25)], s: [D, H, 0.5], mat: 'base' });
  zn.noSupport.add(b.solid({ p: [cx - 0.25, y + H + 0.2, z], s: [D + 0.5, 0.4, W + 1.5], mat: 'dark' }));
  // the registers: shelving in two tiers against the far wall, the lectern on the top one
  const s1 = x0 + 4.5,
    s2 = x0 + 2.2;
  b.solid({ p: [(x0 + s1) / 2, y + 1, z], s: [s1 - x0, 2, W], mat: 'dark' });
  b.solid({ p: [(x0 + s2) / 2, y + 2 + 1, z], s: [s2 - x0, 2, W], mat: 'dark' });
  for (const [xx, top] of [
    [s1, 2],
    [s2, 4],
  ] as const) {
    for (let i = 0; i < 6; i++)
      b.decor(
        'box',
        [xx + 0.03, y + top - 1 - (i % 2) * 0.5, z - 4 + i * 1.6],
        [0.05, 0.42, 1.3],
        i % 3 ? 'alt' : 'base',
      );
    b.decor('box', [xx + 0.04, y + top - 0.03, z], [0.07, 0.07, W - 0.6], 'accent', { glow: 0.7 });
  }
  for (const e of [-1, 1]) block(cx + 1.5, y, z + e * (W / 2 - 0.5), 4, 3.2, 0.9);
  lectern(zn, ...P([x0 + 1.1, y + 4, z]));
  b.breakable('seal', x0 + 1.1, y + 4, z, { id: o.seal });
  lamp(zn, ...P([x0 + 0.6, y + 4, z + 1.6]));
  // the grille across the foot of the shelving, held by two locks on the side walls
  const locks = `${o.id}-locks`;
  zb.entity({
    type: 'mover',
    on: 'goal:' + locks,
    s: S([0.3, 3.2, W - 0.2]),
    path: [P([s1 + 0.4, y + 1.6, z]), P([s1 + 0.4, y - 1.7, z])],
    speed: 3,
    mode: 'once',
    mat: 'dark',
  });
  const ev = [`${o.id}-lock-1`, `${o.id}-lock-2`];
  const lockAt: [number, number][] = [
    [cx - 1, z + W / 2 - 1.2],
    [cx - 1, z - W / 2 + 1.2],
  ];
  lockAt.forEach(([lx, lz], k) => {
    b.decor('box', [lx, y + 1.9, lz + Math.sign(lz - z) * 0.6], [0.4, 3.8, 0.4], 'dark');
    b.breakable('chain', lx, y + 1.6, lz, { id: `${ev[k]}-chain`, fires: ev[k] });
    b.decor('box', [lx, y + 0.02, lz], [1.4, 0.04, 1.4], 'accent', { glow: 0.7 });
  });
  zn.goal({ id: locks, kind: 'switches', ids: ev, label: 'Open the strongroom grille' });
  // the line: through the plaster, the two locks, wait for the grille, up the shelves, the seal-key,
  // down, and back out through the plaster
  const line: Pt[] = [
    [back + 2, y, z, 'x', 0.8],
    [x1 - 1.5, y, z, undefined, 0.8],
    [lockAt[0][0] + 0.5, y, lockAt[0][1] - 0.6, 'x+until:' + ev[0], 0.7],
    [lockAt[1][0] + 0.5, y, lockAt[1][1] + 0.6, 'x+until:' + ev[1], 0.7],
    [s1 + 3.4, y, z - 1, 'until:goal:' + locks, 1],
    [s1 + 2.7, y, z - 1, 'j', 0.6],
    [s1 - 1.2, y + 2, z - 1, undefined, 0.9],
    [s2 + 2.0, y + 2, z - 1, 'j', 0.5],
    [x0 + 1.6, y + 4, z - 0.6, undefined, 0.7],
    [s1 - 0.6, y + 2, z - 1, undefined, 1],
    [s1 + 2.5, y, z - 0.5, undefined, 1],
    [x1 - 1.2, y, z, undefined, 0.8],
    [back + 2, y, z, 'nx', 0.8],
  ];
  return { line: line.map((q) => [...P([q[0], q[1], q[2]]), q[3], q[4]] as Pt), locks };
}
