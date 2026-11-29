/**
 * 1-2 STATUES DON'T BLINK — length: what gives each court its own character beyond the fight.
 *
 *  - the Fountain Court's nymphaeum: the tiered water stair that feeds the fountain, climbed lip by
 *    lip past empty guardian plinths, its sluice gate held by a chain, the spillway down;
 *  - the Clock Court's works: the weight well under the stopped clock (its drive weights hang
 *    still), the gear gallery across frozen wheels, the pendulum stopped mid-swing as a ramp, the
 *    gear case's walls to run;
 *  - the Orchard Court's espaliers: the trained-fruit walls climbed by kicking between them, the
 *    irrigation walk over the orchard (the court seen from above before it is fought), the press
 *    house down to the court's door.
 *
 * Every piece builds at the zone's cursor and moves it on, like the kit's.
 */
import { orchardTree, planter } from '../../kit/halcyon';
import { flight, lane } from '../../kit/joins';
import { canyon, descent, shaft } from '../../kit/shaft';
import { giantSteps, hurdleRun, roofRun } from '../../kit/traverse';
import type { Zone } from '../../kit/zone';

/** An empty plinth: the guardian that stood on it has walked away (its footprints lead off). */
function emptyPlinth(zn: Zone, x: number, y: number, z: number, toward: 1 | -1) {
  const b = zn.b;
  b.decor('box', [x, y + 0.6, z], [1.6, 1.2, 1.6], 'base');
  b.decor('box', [x, y + 1.26, z], [1.9, 0.12, 1.9], 'dark');
  // the two scuffed footprints on its top, and the chips knocked off its edge
  for (const e of [-0.3, 0.3]) b.decor('box', [x + e, y + 1.33, z], [0.3, 0.02, 0.6], 'dark');
  b.decor('box', [x + toward * 0.85, y + 0.9, z + 0.4], [0.3, 0.3, 0.5], 'alt', { r: [0.3, 0.4, 0] });
  b.decor('box', [x + toward * 1.4, y + 0.12, z + 0.2], [0.4, 0.24, 0.3], 'alt', { r: [0, 0.7, 0.2] });
}

/** Falling water: a lit sheet with a pool where it lands. */
function fall(zn: Zone, x: number, top: number, bottom: number, z: number, w: number) {
  const b = zn.b;
  b.decor('box', [x, (top + bottom) / 2, z], [w, top - bottom, 0.06], 'glass', { glow: 0.35 });
  b.decor('box', [x, bottom + 0.03, z - 0.75], [w + 0.4, 0.05, 1.4], 'glass', { glow: 0.15 });
}

/**
 * The Fountain Court's nymphaeum, built after the court: three tiers of the water stair (catch each
 * lip and vault), the guardians' empty plinths on the top tier, the feed channel to the sluice (cut
 * the chain on its pier as you pass, the gate lifts), a run along the cistern's walls, and the
 * spillway down to the arcade.
 */
export function nymphaeum(zn: Zone) {
  const b = zn.b,
    c = zn.course;
  const x = zn.x,
    y0 = zn.y;
  const zs = zn.z;
  giantSteps(zn, 3, { w: 12, depth: 6 });
  for (let k = 0; k < 3; k++) {
    const zr = zs + 8 + k * 6,
      top = y0 + (k + 1) * 2;
    for (const sx of [-1, 1]) fall(zn, x + sx * 4.1, top - 0.05, top - 2, zr - 0.05, 3.2);
    // the basin lip over each fall
    b.decor('box', [x, top + 0.1, zr + 0.15], [12.2, 0.2, 0.3], 'dark');
  }
  // the top tier: the nymphs' niche in the back wall, and the plinths the guardians walked off
  const yt = zn.y,
    zt = zn.z;
  emptyPlinth(zn, x - 4.4, yt, zt - 6, -1);
  emptyPlinth(zn, x + 4.4, yt, zt - 3, 1);
  b.decor('box', [x - 5.4, yt + 3, zt - 1], [0.4, 6, 3.6], 'base');
  b.decor('orb', [x - 5.2, yt + 6, zt - 1], [0.5, 2.4, 3.6], 'alt');

  // the feed channel to the sluice: a walk between two lit runnels
  const z1 = zn.z;
  const L = 22;
  b.plat(x, yt, z1 + L / 2, 8, L);
  for (const sx of [-1, 1]) {
    b.decor('box', [x + sx * 3.1, yt + 0.02, z1 + L / 2], [1, 0.04, L - 0.6], 'glass', { glow: 0.3 });
    b.decor('box', [x + sx * 3.75, yt + 0.25, z1 + L / 2], [0.3, 0.5, L], 'dark');
  }
  zn.checkpoint(z1 + 2);
  // the sluice wall across the channel, its gate held shut by a chain on the left pier
  const gz = z1 + 15;
  for (const sx of [-1, 1]) b.solid({ p: [x + sx * 3.1, yt + 3.5, gz], s: [1.8, 7, 1.4], mat: 'base' });
  zn.noSupport.add(b.solid({ p: [x, yt + 5.8, gz], s: [4.4, 2.4, 1.4], mat: 'base' }));
  b.decor('box', [x, yt + 7.2, gz], [8.4, 0.4, 2], 'dark');
  b.decor('box', [x, yt + 4.3, gz - 0.74], [1, 0.5, 0.1], 'accent', { glow: 0.8 });
  const ev = zn.uid('sluice');
  zn.b.entity({
    type: 'mover',
    on: ev,
    s: [4.4, 4.6, 0.35],
    path: [
      [x, yt + 2.3, gz],
      [x, yt + 7.2, gz],
    ],
    speed: 4,
    mode: 'once',
    mat: 'dark',
  });
  // the chain runs up the pier's near face from a cleat at head height
  b.decor('box', [x + 1.7, yt + 0.5, gz - 2.4], [0.5, 1, 0.5], 'dark');
  b.breakable('chain', x + 1.7, yt + 2.4, gz - 2.4, { id: `${ev}-chain`, fires: ev });
  b.decor('box', [x + 1.7, yt + 0.02, gz - 2.4], [1.6, 0.04, 1.6], 'accent', { glow: 0.7 });
  zn.pt(0.3, 0, gz - 7, 'x', 1);
  zn.pt(0.3, 0, gz - 1.6, 'nx+until:' + ev, 0.8);
  zn.pt(0, 0, gz + 3);
  zn.z = z1 + L;

  // the cistern behind the sluice: along its walls over the reservoir
  c.wallChain();
  // and down the spillway to the arcade
  c.chute(6, 26);
  // the overflow basins below it, round stepping-pools to hop between
  const h0 = zn.z;
  c.gaps(3, 3.4);
  for (let k = 0; k < 2; k++) {
    const bz = h0 + 14 + 3.4 + 3.5 + k * 10.4;
    b.decor('orb', [zn.x, zn.y - 0.55, bz], [7.4, 0.5, 7.4], 'base');
    b.decor('orb', [zn.x, zn.y - 0.9, bz - 5.2], [3.2, 0.2, 3.2], 'glass', { glow: 0.2 });
  }
}

/**
 * The guardians' processional, before the Fountain Court: the way the route guardians stood along,
 * every plinth empty now. Low walls between the plinths to jump, the fallen garlands to slide under.
 */
export function processional(zn: Zone) {
  const b = zn.b;
  hurdleRun(zn, {
    pattern: 'jsj',
    w: 10,
    dress: (kind, z, y) => {
      if (kind === 's') {
        // a garland beam hung between two plinths, sagging to slide height
        b.decor('box', [zn.x, y + 2.6, z], [10.4, 0.2, 0.3], 'accent', { glow: 0.2 });
      }
      emptyPlinth(zn, zn.x + 6.2, y, z + 3, -1);
      emptyPlinth(zn, zn.x - 6.2, y, z + 3, 1);
    },
  });
}

/** A great gear wheel standing on edge beside the line (decoration): rim, spokes, teeth. */
function gearWheel(zn: Zone, x: number, y: number, z: number, r: number, k: number) {
  const b = zn.b;
  b.decor('orb', [x, y, z], [0.5, r * 2, r * 2], 'dark');
  b.decor('orb', [x + 0.05, y, z], [0.52, r * 1.5, r * 1.5], 'base');
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 4 + k * 0.3;
    b.decor('box', [x + 0.1, y, z], [0.3, 0.35, r * 1.9], 'dark', { r: [a, 0, 0] });
  }
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI * 2) / 10 + k;
    b.decor('box', [x, y + Math.sin(a) * r, z + Math.cos(a) * r], [0.45, 0.5, 0.5], 'dark', { r: [a, 0, 0] });
  }
  b.decor('box', [x + 0.3, y, z], [0.4, 0.7, 0.7], 'accent', { glow: 0.5 });
}

/**
 * The Clock Court's works, built past the clock tower: the weight well (five ledges up past the
 * drive weights hanging still on their cables), the gear gallery (frozen wheels either side of a
 * row of islands to hop), the pendulum stopped mid-swing (its rod a ramp down), the gear case's
 * walls to run, and down the far well to the street.
 */
export function clockworks(zn: Zone) {
  const b = zn.b,
    c = zn.course;
  lane(zn, 8, 10, { cp: true });
  const s = shaft(zn, { mode: 'ledges', ledges: 5, w: 10 });
  // the weights: three iron blocks hanging still from cables in the middle of the well
  for (const [dx, dz, h] of [
    [-1.2, -1, 3.2],
    [1.4, 0.6, 5],
    [-0.4, 1.8, 7.2],
  ] as const) {
    b.decor('box', [s.x + dx, s.y0 + h, s.z + dz], [1.1, 1.6, 1.1], 'dark');
    b.decor(
      'box',
      [s.x + dx, (s.y0 + h + 0.8 + s.y1 + 5) / 2, s.z + dz],
      [0.06, s.y1 + 5 - s.y0 - h - 0.8, 0.06],
      'dark',
    );
  }
  // the gear gallery: islands between frozen wheels (the wheels stand either side)
  const g0 = zn.z;
  c.gaps(3, 3.2);
  for (let k = 0; k < 4; k++) {
    const gz = g0 + 10 + k * 8;
    gearWheel(zn, zn.x + (k % 2 ? 6.6 : -6.6), zn.y + 1.5, gz, 3.4 + (k % 2) * 0.8, k);
  }
  // the pendulum, stopped mid-swing: its rod slants down from the gallery to the case floor
  const p0 = zn.z,
    py = zn.y;
  b.plat(zn.x, py, p0 + 3, 8, 6);
  b.ramp([zn.x, py, p0 + 6], [zn.x, py - 4, p0 + 22], 2.4);
  // the bob, hung in the air where it stopped (off the rod's foot), its shadow on the case floor
  b.decor('orb', [zn.x - 3.2, py - 3, p0 + 24], [3.6, 3.6, 1.4], 'accent', { glow: 0.2 });
  b.decor('box', [zn.x - 3.2, py - 4 + 0.02, p0 + 24], [3, 0.03, 1.6], 'dark');
  zn.pt(0, 0, p0 + 5, undefined, 1);
  zn.pt(0, -4, p0 + 21.5, undefined, 1.2);
  zn.y = py - 4;
  zn.z = p0 + 22;
  lane(zn, 6, 8);
  // along the gear case
  c.wallChain();
  descent(zn, { ledges: 2, w: 10 });
}

/**
 * The Orchard Court's espaliers, built before the court: the trained-fruit walls climbed by kicking
 * from one to the other, the irrigation walk along the top of the orchard's wall (the court below,
 * its trees and terrace, seen before it is fought), and down through the press house to the door.
 */
export function espaliers(zn: Zone) {
  const b = zn.b;
  // the apiary lane first: rows of hives to jump, the smokers' frames to slide under
  hurdleRun(zn, {
    pattern: 'jsjj',
    w: 9,
    dress: (kind, z, y) => {
      for (const sx of [-1, 1]) {
        b.decor('box', [zn.x + sx * 5.6, y + 0.6, z + 2], [1, 1.2, 1], 'alt');
        b.decor('box', [zn.x + sx * 5.6, y + 1.28, z + 2], [1.2, 0.16, 1.2], 'dark');
      }
      if (kind === 'j') b.decor('box', [zn.x, y + 0.84, z], [8.2, 0.08, 0.8], 'accent');
    },
  });
  const x = zn.x,
    y = zn.y,
    z0 = zn.z;
  const { top } = canyon(zn, 3);
  // the espalier: branches trained flat on both walls, fruit on them
  for (const sx of [-1, 1])
    for (let k = 0; k < 6; k++) {
      const zz = z0 + 10 + k * 4.4;
      const yy = y + 1.4 + (k % 3) * 2.2;
      b.decor('box', [x + sx * 2.55, yy, zz], [0.08, 0.14, 3.6], 'dark');
      b.decor('box', [x + sx * 2.55, yy + 0.9, zz + 0.6], [0.08, 1.8, 0.12], 'dark');
      b.decor('orb', [x + sx * 2.6, yy + 0.35, zz - 0.8], [0.3, 0.3, 0.3], 'accent');
      b.decor('orb', [x + sx * 2.6, yy + 0.4, zz + 1.1], [0.28, 0.28, 0.28], 'accent');
    }
  void top;
  // the irrigation walk: a narrow channel-top over the orchard, its runnel beside the path
  const w0 = zn.z;
  const L = 34;
  b.plat(zn.x, zn.y, w0 + L / 2, 4, L);
  b.decor('box', [zn.x + 1.6, zn.y + 0.03, w0 + L / 2], [0.7, 0.05, L - 0.5], 'glass', { glow: 0.3 });
  zn.checkpoint(w0 + 2);
  zn.pt(-0.4, 0, w0 + L - 1, undefined, 1.2);
  // trees standing below the walk (their crowns at its height), and planters along it
  for (let k = 0; k < 4; k++) {
    orchardTree(zn, zn.x + (k % 2 ? 6 : -6), y, w0 + 4 + k * 8, 6.2, k + 4);
    planter(zn, zn.x - 1.4, zn.y, w0 + 6 + k * 8, 1, 1.6);
  }
  zn.z = w0 + L;
  // the pergola tops: a row of vine-covered frames to run along, hopping from one to the next
  const r0 = zn.z;
  const tops = roofRun(zn, 4, { w: 2.2, h: 2.4, len: 7, gap: 2.4, floorW: 8 });
  for (const tz of tops)
    for (const sx of [-1, 1]) {
      b.decor('box', [zn.x + sx * 0.9, zn.y + 1.2, tz], [0.2, 2.4, 6.6], 'dark');
      b.decor('box', [zn.x, zn.y + 2.45, tz], [2.6, 0.1, 6.8], 'alt');
      b.decor('box', [zn.x + sx * 1.15, zn.y + 2.2, tz], [0.3, 0.5, 6], 'accent');
    }
  void r0;
  // the press house: down its stair to the court's level
  lane(zn, 6, 8);
  flight(zn, -(zn.y - y), 8, 4);
  // the press itself, and the barrels of last year's cider along the wall
  const pz = zn.z;
  lane(zn, 14, 10, { cp: true });
  b.decor('box', [zn.x - 3.4, zn.y + 1.2, pz + 7], [2.6, 2.4, 2.6], 'dark');
  b.decor('box', [zn.x - 3.4, zn.y + 3.2, pz + 7], [0.4, 1.6, 0.4], 'dark');
  b.decor('box', [zn.x - 3.4, zn.y + 4, pz + 7], [3.4, 0.3, 0.3], 'alt');
  for (let k = 0; k < 3; k++) b.breakable('barrel', zn.x + 3.6, zn.y, pz + 3 + k * 3.2, {});
}
