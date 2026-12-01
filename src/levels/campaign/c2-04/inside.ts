/**
 * 2-4 FROZEN WAVE — zone 2: inside the wave.
 *
 * The street runs on into the wave itself: a tunnel of glass water with the drowned square lit
 * through it from above. The way is shut by a stasis field: a fog of stopped time, held up by an
 * anchor on the square's fountain, and two Stalkers keeping it. Break the anchor and the fog goes.
 * Down a side street the sunken tram hangs in the water where the flood lifted it.
 */
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp, tenement } from '../../kit/maren';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { debris, scene, waveFace } from './plated';

const GROUND = -26;
const FIGHT = 'c2-04-field-1';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-04-b', seed: 2402, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  // ===== A. Into the wave: a tunnel of glass water ================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 16, 12, 32);
    zn.pt(0, 0, z0 + 30);
    zn.z = z0 + 32;
    // the tunnel: water standing in arches over the street
    for (let k = 0; k < 5; k++) {
      const zz = z0 + 4 + k * 6.5;
      for (const e of [-1, 1])
        b.decor('box', [e * 7.5, 5, zz], [3, 10, 4], 'glass', { glow: 0.1, r: [0, 0, e * 0.2] });
      b.decor('box', [0, 11, zz], [18, 3, 4], 'glass', { glow: 0.14 });
    }
    scene(zn, 'c2-04-scene-3', 3.8, 0, z0 + 18, 'umbrellas');
    debris(zn, [-3.5, 7.5, z0 + 12], [2.4, 1, 3.6], 'alt', 'door');
    zn.comms({
      id: 'c2-04-inside',
      who: 'kite',
      at: { p: [0, 2, z0 + 10], s: [12, 6, 6] },
      text: 'There are people in the water. Not moving. Just… caught. Like a photograph.',
    });
  }

  // ===== B. The drowned square: the first stasis field ============================================
  const ANCHOR = 'c2-04-anchor-1';
  {
    const z0 = zn.z;
    const W = 26,
      D = 34;
    const x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + D / 2, W, D);
    zn.checkpoint(z0 + 3);
    // the fountain with the anchor on it
    const fz = z0 + 14;
    b.solid({ p: [x + 5, y + 0.45, fz], s: [5, 0.9, 5], mat: 'base' });
    b.decor('box', [x + 5, y + 0.95, fz], [4.2, 0.1, 4.2], 'glass', { glow: 0.2 });
    b.breakable('pylon', x + 2, y, fz - 3.6, { id: ANCHOR, scale: 2, fires: ANCHOR, ground: y });
    // the field: it fills the far end of the square, and goes with the anchor
    b.entity({
      type: 'gravity',
      p: [x, y + 3, z0 + 27],
      s: [W - 1, 6, 12],
      scale: 0.7,
      slow: 2.2,
      until: ANCHOR,
    });
    b.prompt([x, y + 1.5, z0 + 4], [W, 4, 4], 'look', 'A stasis field. Its anchor is on the fountain');
    zn.fight({
      id: FIGHT,
      floors: [
        {
          id: 'square',
          y,
          poly: [
            [x - W / 2 + 0.6, z0 + 2],
            [x + W / 2 - 0.6, z0 + 2],
            [x + W / 2 - 0.6, z0 + 20],
            [x - W / 2 + 0.6, z0 + 20],
          ],
        },
      ],
      trigger: { p: [x, y + 2, z0 + 6], s: [W, 4, 4] },
      obstacles: [{ p: [x + 5, y + 0.45, fz], s: [5, 0.9, 5] }],
      waves: [
        {
          spawns: [
            { kind: 'stalker', p: [x - 4, y, z0 + 15], asleep: true, wake: 10 },
            { kind: 'stalker', p: [x + 8, y, z0 + 18], asleep: true, wake: 10 },
          ],
        },
        { when: 0, delay: 1, spawns: [{ kind: 'stalker', p: [x, y, z0 + 18], hardElite: true }] },
      ],
    });
    zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Deal with the keepers' });
    zn.goal({ id: 'anchor-1', kind: 'destroy', tag: ANCHOR, count: 1, label: 'Break the anchor' });
    for (const sx of [-W / 2 + 1, W / 2 - 1]) gaslamp(zn, x + sx, y, z0 + 8, 3.6, sx > 0 ? -1 : 1);
    waveFace(zn, x - 30, x + 30, y - 4, z0 + D + 6, 24, 0.2);
    zn.at(x, y, z0 + 8, undefined, 1.4);
    zn.at(x + 0.6, y, fz - 6, 'x', 0.8);
    zn.at(x + 0.4, y, fz - 3.6, `until:${ANCHOR}`, 0.8);
    zn.at(x - 1, y, fz + 4, 'nx', 1);
    zn.at(x, y, z0 + D - 1, undefined, 1.2);
    zn.z = z0 + D;
  }

  // ===== C. The tram street (a side branch) and on up the stairs ==================================
  {
    const z0 = zn.z;
    lane(zn, 16, 10, { cp: true });
    // the side street on the right: the sunken tram hangs where the flood lifted it
    const tx = zn.x - 13,
      ty = zn.y;
    b.plat(tx, ty, z0 + 8, 16, 12);
    debris(zn, [tx - 2, ty + 2.8, z0 + 8], [3, 3, 9], 'alt', 'slab');
    for (let k = 0; k < 4; k++)
      b.decor('box', [tx - 0.45, ty + 3.4, z0 + 4.8 + k * 2.1], [0.05, 1, 1.4], 'accent', { glow: 0.4 });
    b.decor('box', [tx - 2, ty + 6.4, z0 + 8], [0.1, 3, 0.1], 'dark');
    b.trigger([tx + 2, ty + 1.5, z0 + 8], [4, 3, 8], 'done:tram');
    zn.goal({ id: 'tram', kind: 'custom', optional: true, label: 'Find the sunken tram' });
    zn.secret('c2-04-tram', [tx + 2, ty + 1.5, z0 + 8], [4, 3, 8]);
    scene(zn, 'c2-04-scene-4', tx + 4, ty, z0 + 3, 'cart');
    for (let k = 0; k < 3; k++)
      tenement(zn, {
        x: tx - 12,
        z0: z0 - 4 + k * 9,
        z1: z0 + 4 + k * 9,
        w: 7,
        top: ty + 9 + k * 2,
        faces: 'lsn',
        water: GROUND,
        seed: k + 4,
      });
  }
  c.stairs(4, 0.7);
  c.wallChain();
  c.gaps(2, 3.2);
  {
    const z0 = zn.z;
    lane(zn, 12, 10, { cp: true });
    gaslamp(zn, zn.x - 4.6, zn.y, z0 + 6, 3.6, 1);
  }

  densify(zn);
  zn.dressing = {
    districts: { rooftops: 0.4 },
    only: { rooftops: ['mast'] },
    density: 0.2,
    details: ['metropolis'],
    flora: 0.2,
  };
  return zn.close({ w: 8 });
}
