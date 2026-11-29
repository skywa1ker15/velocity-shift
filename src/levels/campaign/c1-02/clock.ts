/**
 * 1-2 STATUES DON'T BLINK — zone 2: the Clock Court.
 *
 * Over the arcade whose roof gives way underfoot, the fork at the old exchange, up between the
 * arcade's back walls and down the well stair to the second court: the great lamp hung over its
 * middle (cut its chain at the post), a dais, and three Stalkers. Beyond the court's gate stands
 * the clock tower, stopped at a quarter to three. Its stair climbs inside; near the top the stair
 * is gone and the wall itself is the way on, to the door behind the clock face and out along the
 * minute hand, where the level's shard is. Higher still is the bell-ringer's loft.
 */
import { arena, trapDrop } from '../../kit/arena';
import { planter, wallLantern } from '../../kit/halcyon';
import { lane } from '../../kit/joins';
import { wallX, wallZ } from '../../kit/parts';
import { canyon, descent } from '../../kit/shaft';
import { Zone, type Pt } from '../../kit/zone';
import type { LevelData } from '../../types';
import { arcaded, dressCivic, GROUND } from './civic';
import { densify } from '../../kit/density';
import { clockworks } from './setpieces';

const FIGHT = 'c1-02-clock';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-02-b', seed: 1202, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  // ===== A. Over the arcade: its roof gives way ====================================================
  zn.comms({
    id: 'c1-02-roof',
    who: 'dess',
    on: 'zone:start',
    text: 'Stay off the squares. Take the arcade roof. And Kite: it is old. Do not stop on it.',
  });
  arcaded(zn, () => {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 10, 12, 20);
    zn.pt(0, 0, z0 + 18);
    zn.z = z0 + 20;
  });
  c.collapseRun(5);

  // ===== B. The exchange fork, the back walls, the well stair ======================================
  c.splitRoute();
  canyon(zn, 3);
  descent(zn, { ledges: 2, w: 10 });
  arcaded(zn, () => lane(zn, 12, 12));

  // ===== C. The Clock Court ========================================================================
  const a = arena(zn, {
    fight: FIGHT,
    w: 34,
    d: 36,
    wallH: 7,
    exitGate: `goal:${FIGHT}`,
    cover: [
      { x: -10, z: -8, w: 6, d: 1.2, h: 1.3 },
      { x: 10, z: -8, w: 6, d: 1.2, h: 1.3 },
      { x: -11, z: 6, w: 1.6, d: 1.6, h: 2.6, mat: 'base' },
      { x: 4, z: 12, w: 1.2, d: 5, h: 1.3 },
    ],
    raised: [{ id: 'dais', x: 11, z: 11, w: 8, d: 8, h: 1.5, steps: 's' }],
    waves: [
      {
        spawns: [
          { kind: 'stalker', x: -8, z: 10, asleep: true, wake: 12 },
          { kind: 'stalker', x: 2, z: 6, asleep: true, wake: 12 },
          { kind: 'stalker', x: 11, z: 11, on: 'dais', asleep: true, wake: 12 },
        ],
      },
    ],
    line: [
      [-5, -14],
      [-5, 0, undefined, 1.4],
      [-3, 14, undefined, 1.4],
    ],
  });
  // the great lamp over the middle; its chain is tied off at a post by the left wall
  trapDrop(zn, a, { id: 'clock-lamp', x: 1, z: 0, height: 6.4, r: 2.6, tie: [15.2, -3] });
  for (const sx of [-16.6, 16.6]) {
    wallLantern(zn, a.x + sx, a.y + 3.6, a.z - 10, sx > 0 ? -1 : 1);
    wallLantern(zn, a.x + sx, a.y + 3.6, a.z + 4, sx > 0 ? -1 : 1);
  }
  planter(zn, a.x - 15, a.y, a.z - 14, 1.6, 5);
  planter(zn, a.x + 15, a.y, a.z - 14, 1.6, 5);
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Clear the Clock Court' });
  zn.goal({
    id: 'c1-02-untouched',
    kind: 'clear',
    fight: FIGHT,
    untouched: true,
    optional: true,
    label: 'Clear a court without being hit',
  });
  zn.comms({
    id: 'c1-02-three',
    who: 'dess',
    on: `fight:${FIGHT}:start`,
    text: 'Three. See the lamp over the middle? Its chain is tied off at the wall. Cut it.',
  });
  zn.comms({
    id: 'c1-02-three-down',
    who: 'dess',
    on: `fight:${FIGHT}:clear`,
    text: 'Clear. That clock stopped when the signal did. One court left.',
  });

  // ===== D. Past the clock tower ====================================================================
  clockTower(zn);
  clockworks(zn); // length:
  c.doubleGap();
  arcaded(zn, () => lane(zn, 14, 12, { cp: true }));

  // levels-ch1a: the density pass (furniture, clutter and breakables along the line)
  densify(zn);
  zn.dressing = {
    districts: { colonnade: 1 },
    only: { colonnade: ['arcade', 'obelisk'] },
    density: 0.5,
    details: ['expanse', 'metropolis'],
    flora: 1.3,
  };
  dressCivic(zn);
  return zn.close({ w: 8 });
}

/**
 * The clock tower, on the runner's left past the court. The line runs by its foot; the shard
 * route goes in by the door, up the stair, along the wall, up to the loft, and out along the
 * minute hand.
 */
function clockTower(zn: Zone) {
  const b = zn.b,
    y = zn.y,
    x = zn.x,
    z0 = zn.z;
  const W = 18,
    hf = W / 2,
    lw = 3,
    m = hf - lw / 2,
    t = 1,
    H = 24;
  const TX = x + 7 + t + hf, // the lane is 14 wide; the tower's right wall stands on its edge
    TZ = z0 + 8 + t + hf;
  const P = (lx: number, ly: number, lz: number, act?: string, r?: number): Pt => [
    TX + lx,
    y + ly,
    TZ + lz,
    act,
    r,
  ];

  // the lane past the tower, and the forecourt in front of its door
  b.plat(x, y, z0 + 18, 14, 36);
  zn.checkpoint(z0 + 3);
  b.plat(TX, y, z0 + 4, W + 2 * t, 8);
  // the tower: floor, walls (the door is in the near wall, facing the forecourt)
  b.plat(TX, y, TZ, W + 2 * t, W + 2 * t);
  wallX(zn, TX - hf - t, TX + hf + t, TZ - hf - t / 2, y, H, t, [{ c: TX, w: 4, h: 3.6 }]);
  wallX(zn, TX - hf - t, TX + hf + t, TZ + hf + t / 2, y, H, t);
  wallZ(zn, TX + hf + t / 2, TZ - hf, TZ + hf, y, H, t);
  // the right wall (toward the lane), in three lengths: the middle one is the wall-run; the near
  // one has the door behind the clock face, 14 m up
  const rx = TX - hf - t / 2;
  const doorZ = -4.2,
    doorW = 2.4,
    doorY = 14,
    doorH = 3;
  const seg = (za: number, zb: number, ya: number, yb: number, wallrun = false) =>
    b.solid({
      p: [rx, y + (ya + yb) / 2, TZ + (za + zb) / 2],
      s: [t, yb - ya, zb - za],
      mat: wallrun ? 'alt' : 'base',
      wallrun,
    });
  seg(-hf, -2.5, 0, doorY);
  zn.noSupport.add(seg(-hf, doorZ - doorW / 2, doorY, doorY + doorH));
  zn.noSupport.add(seg(doorZ + doorW / 2, -2.5, doorY, doorY + doorH));
  zn.noSupport.add(seg(-hf, -2.5, doorY + doorH, H));
  seg(-2.5, 4, 0, H, true);
  seg(4, hf, 0, H);

  // the stair: giant steps spiralling round the inside (left wall, far wall, right wall, near wall)
  const ledge = (ax0: number, ax1: number, az0: number, az1: number, ly: number) => {
    zn.noSupport.add(
      b.solid({
        p: [TX + (ax0 + ax1) / 2, y + ly - 0.3, TZ + (az0 + az1) / 2],
        s: [ax1 - ax0, 0.6, az1 - az0],
        mat: 'alt',
      }),
    );
    b.decor(
      'box',
      [TX + (ax0 + ax1) / 2, y + ly + 0.012, TZ + (az0 + az1) / 2],
      [ax1 - ax0 - 0.5, 0.02, az1 - az0 - 0.5],
      'accent',
      {
        glow: 0.25,
      },
    );
  };
  ledge(hf - lw, hf, -hf, hf - lw, 2); // 0 left
  ledge(-hf + lw, hf, hf - lw, hf, 4); // 1 far
  ledge(-hf, -hf + lw, -hf + lw, hf, 6); // 2 right
  ledge(-hf, hf - lw, -hf, -hf + lw, 8); // 3 near
  ledge(hf - lw, hf, -hf, hf - lw, 10); // 4 left
  ledge(-hf + lw, hf, hf - lw, hf, 12); // 5 far
  // 6 right, with its middle gone: the far corner, then nothing for six metres, then the near end
  ledge(-hf, -hf + lw, 3.5, hf, 14);
  ledge(-hf, -hf + lw, -hf + lw, -2.5, 14);
  // 7 near: only a metre above the right ledge's near end (the wall-run can carry straight onto it)
  ledge(-hf, hf - lw, -hf, -hf + lw, 15);
  // 8: the bell-ringer's loft, a gallery along the left wall
  ledge(3, hf, -hf, hf, 17);
  zn.secret('c1-02-loft', [TX + 6, y + 18.6, TZ], [6, 3.2, W]);
  // the bell, its yoke and ropes, hung over the well
  b.decor('box', [TX, y + H - 1, TZ], [W, 0.5, 0.6], 'dark');
  b.decor('orb', [TX - 1, y + H - 3.2, TZ], [3.2, 3.6, 3.2], 'accent', { glow: 0.35 });
  b.decor('box', [TX - 1, y + H - 1.6, TZ], [0.3, 1.2, 0.3], 'dark');
  for (const rz of [-0.6, 0.6]) b.decor('box', [TX + 2.2, y + 9, TZ + rz], [0.06, 18, 0.06], 'dark');
  b.breakable('bench', TX + 7.6, y + 17, TZ + 6, { ground: y + 17, yaw: Math.PI / 2 });
  b.breakable('crate', TX + 7.4, y + 17, TZ - 6.5, { ground: y + 17, yaw: 0.4 });
  b.breakable('urn', TX + 4.4, y + 17, TZ + 7.6, { ground: y + 17 });

  // the minute hand: a beam along the wall's outside, from the hub toward the near end, at the
  // door's height. The shard is at its tip.
  const hx = TX - hf - t - 0.5;
  zn.noSupport.add(b.solid({ p: [hx, y + doorY - 0.25, TZ - 3], s: [1, 0.5, 8], mat: 'dark' }));
  b.decor('box', [hx, y + doorY + 0.012, TZ - 6.4], [0.8, 0.02, 1], 'accent', { glow: 0.8 });
  zn.shard(hx, y + doorY + 1.1, TZ - 6.5);
  // the face (toward the lane), its rim, the hours, the hour hand; a second face toward the court
  const fx = TX - hf - t - 0.08;
  b.decor('pillar', [fx, y + 14.5, TZ + 1], [16, 0.16, 16], 'glass', { r: [0, 0, Math.PI / 2], glow: 0.12 });
  b.decor('ring', [fx - 0.05, y + 14.5, TZ + 1], [8.1, 0.3, 8.1], 'dark', { r: [0, Math.PI / 2, 0] });
  for (let k = 0; k < 12; k++) {
    const an = (k / 12) * Math.PI * 2;
    b.decor(
      'box',
      [fx - 0.14, y + 14.5 + Math.cos(an) * 6.9, TZ + 1 + Math.sin(an) * 6.9],
      [0.08, k % 3 ? 0.5 : 1, 0.3],
      'accent',
      {
        glow: 0.7,
        r: [-an, 0, 0],
      },
    );
  }
  b.decor('box', [fx - 0.16, y + 14.5 + 1.5, TZ + 1 + 2.2], [0.1, 5.4, 0.5], 'dark', { r: [-0.97, 0, 0] });
  b.decor('orb', [fx - 0.2, y + 14.5, TZ + 1], [0.9, 0.9, 0.9], 'accent', { glow: 0.6 });
  const sz = TZ - hf - t - 0.08;
  b.decor('pillar', [TX, y + 15, sz], [13, 0.16, 13], 'glass', { r: [Math.PI / 2, 0, 0], glow: 0.12 });
  b.decor('ring', [TX, y + 15, sz - 0.05], [6.6, 0.26, 6.6], 'dark');
  b.decor('box', [TX + 2.6, y + 15, sz - 0.14], [5.2, 0.4, 0.1], 'dark');
  b.decor('box', [TX - 1.3, y + 16.1, sz - 0.14], [0.4, 3.4, 0.1], 'dark', { r: [0, 0, 0.9] });
  // copings and the cap
  for (const cz of [TZ - hf - t / 2, TZ + hf + t / 2])
    b.decor('box', [TX, y + H + 0.25, cz], [W + 2 * t + 0.6, 0.5, t + 0.6], 'dark');
  for (const cx of [TX - hf - t / 2, TX + hf + t / 2])
    b.decor('box', [cx, y + H + 0.25, TZ], [t + 0.6, 0.5, W - 0.6], 'dark');
  b.decor(
    'shard',
    [TX, y + H + 0.5, TZ],
    [(hf + t + 0.6) * Math.SQRT2, 10, (hf + t + 0.6) * Math.SQRT2],
    'alt',
    {
      r: [0, Math.PI / 4, 0],
    },
  );
  b.decor('box', [TX, y + H + 11, TZ], [0.2, 2, 0.2], 'accent', { glow: 0.8 });
  wallLantern(zn, TX - 3.4, y + 3.8, TZ - hf - t - 0.1, 1);

  // the shard route (a branch off the line at the forecourt)
  zn.detour(
    [TX, y, z0 + 4, undefined, 1.4],
    [TX, y, TZ - hf - 1.2, undefined, 1.2],
    // the stair: run at each ledge's end and jump 2.7 m short of it
    P(-m, 0, -m, undefined, 0.9),
    P(hf - lw - 2.7, 0, -m, 'j', 0.6),
    P(m, 2, -m, undefined, 1.1),
    P(m, 2, hf - lw - 2.7, 'j', 0.6),
    P(m, 4, m, undefined, 1.1),
    P(-hf + lw + 2.7, 4, m, 'j', 0.6),
    P(-m, 6, m, undefined, 1.1),
    P(-m, 6, -hf + lw + 2.7, 'j', 0.6),
    P(-m, 8, -m, undefined, 1.1),
    P(hf - lw - 2.7, 8, -m, 'j', 0.6),
    P(m, 10, -m, undefined, 1.1),
    P(m, 10, hf - lw - 2.7, 'j', 0.6),
    P(m, 12, m, undefined, 1.1),
    P(-hf + lw + 2.7, 12, m, 'j', 0.6),
    P(-m, 14, m, undefined, 1),
    // the wall: jump at it from the ledge's end and run it over the gap
    P(-hf + 0.75, 14, 6.4, undefined, 0.6),
    P(-hf + 0.7, 14, 4.6, 'j', 0.6),
    P(-hf + 0.45, 15, 1.5, undefined, 1),
    P(-hf + 0.45, 15, -2.0, undefined, 1),
    // on to the near ledge (a metre up: the run carries onto it, or a stride vaults it), then
    // one more step to the loft
    P(-m, 15, -m, undefined, 1.3),
    P(0.3, 15, -m, 'j', 0.6),
    P(4.6, 17, -m, undefined, 1.1),
    P(6, 17, 0, undefined, 1.4),
    // back down: off the gallery onto the near ledge, off that onto the right ledge's near end
    P(6, 17, -m, undefined, 1.1),
    P(-m, 15, -m, undefined, 0.9),
    P(-m, 14, doorZ, undefined, 0.8),
    // out by the door behind the clock face, along the minute hand to its tip, and off
    P(-hf - 0.5, 14, doorZ, undefined, 0.6),
    P(-hf - t - 0.5, 14, doorZ, undefined, 0.5),
    P(-hf - t - 0.5, 14, -6.3, undefined, 0.5),
    [x + 3, y, TZ - 8, undefined, 2.2],
  );
  zn.pt(0, 0, z0 + 34);
  zn.z = z0 + 36;
}
