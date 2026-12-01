/**
 * 2-2 THE STACKS — zone 3: the rotunda.
 *
 * The library's domed heart, flooded to its upper gallery. The third sluice is up there: cut it and
 * the water falls to the middle gallery. There a counterweight holds the last drain shut: cut it
 * loose and the rotunda empties, down to the catalogue desk on its floor. A door on the middle
 * gallery opens on a reading room nobody has seen since the flood (an optional find, only there
 * while the water stands at that level).
 */
import { counterweight, doorWall, risingWater } from '../../kit/cistern';
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp, weed } from '../../kit/maren';
import { gate } from '../../kit/parts';
import { hurdleRun } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { bookcases, sluice } from './hall';

const GROUND = -20;
const TOP = 9;
const MID = 5;

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-02-c', seed: 2203, ground: GROUND, start: [0, TOP, 0] });
  const b = zn.b;
  zn.campaign.wet = 0.6;

  // ===== A. The upper door ========================================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, TOP, z0 + 8, 8, 16);
    zn.pt(0, 0, z0 + 14);
    zn.z = z0 + 16;
  }
  // ===== A2. The upper stacks: a gallery run round the dome's drum, along the shelves ================
  {
    const c = zn.course;
    c.gaps(2, 3);
    hurdleRun(zn, {
      pattern: 'sj',
      dress: (kind, z, y) => kind === 'j' && bookcases(zn, zn.x, y, z - 0.4, z + 0.4, 0.9, 1, 3),
    });
    c.wallChain();
    const z0 = zn.z;
    // the landing before the rotunda's door (stopping short of the wall's face)
    b.plat(zn.x, TOP, z0 + 3.65, 8, 7.3);
    zn.pt(0, 0, z0 + 6);
    zn.z = z0 + 8.5;
  }

  // ===== B. The rotunda ============================================================================
  const S1 = 'c2-02-sluice-3',
    S2 = 'c2-02-weight';
  const R = 15;
  const x = zn.x,
    z0 = zn.z,
    zc = z0 + R,
    z1 = z0 + 2 * R;
  const H = 16;
  b.plat(x, 0, zc, 2 * R + 2, 2 * R, { mat: 'dark' });
  // walls: the near and far with their doors, the sides plain
  doorWall(zn, 'x', z0 - 0.5, x - R - 1, x + R + 1, 0, H, 1, [{ c: x, w: 4, sill: TOP, h: 4 }], 'base');
  doorWall(zn, 'x', z1 + 0.5, x - R - 1, x + R + 1, 0, H, 1, [{ c: x, w: 4, sill: 0, h: 4.5 }], 'base');
  doorWall(zn, 'z', x - R - 0.5, z0, z1, 0, H, 1, [], 'base');
  doorWall(zn, 'z', x + R + 0.5, z0, z1, 0, H, 1, [{ c: zc, w: 3, sill: MID, h: 3.4 }], 'base');
  // corner piers to round it off (decoration), bookcases round the walls, the dome over it
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      b.decor('box', [x + sx * (R - 2), H / 2, zc + sz * (R - 2)], [4, H, 4], 'base', {
        r: [0, Math.PI / 4, 0],
      });
  for (const sx of [-1, 1])
    bookcases(zn, x + sx * (R - 0.4), 0, z0 + 4, z1 - 4, H - 3, -sx as 1 | -1, sx > 0 ? 11 : 12);
  b.decor('orb', [x, H, zc], [2 * R, 10, 2 * R], 'alt');
  b.decor('box', [x, H + 4.6, zc], [4, 1.2, 4], 'glass', { glow: 0.5 });
  // the water: three levels
  risingWater(zn, {
    x,
    z: zc,
    w: 2 * R - 0.1,
    d: 2 * R - 0.1,
    levels: [TOP, MID, 0.05],
    stages: [
      { on: S1, at: 1 },
      { on: S2, at: 2 },
    ],
    speed: 2,
  });
  // the upper gallery along the near wall, with the third sluice
  b.plat(x, TOP, z0 + 2, 2 * R, 4, { mat: 'dark' });
  const s1 = sluice(zn, x - 8, TOP, z0 + 2.6, S1);
  // the middle gallery along the far wall, with the counterweight's post
  b.plat(x, MID, z1 - 2.5, 2 * R, 5, { mat: 'dark' });
  counterweight(zn, {
    weight: [x + 9, MID + 4, z1 - 3],
    drop: 4,
    post: [x + 4, MID, z1 - 2.5],
    event: S2,
    size: 1.8,
  });
  // the catalogue desk on the floor, in the middle
  b.solid({ p: [x, 0.5, zc], s: [4, 1, 2], mat: 'alt' });
  b.decor('box', [x, 1.1, zc], [3.6, 0.2, 1.6], 'accent', { glow: 0.6 });
  for (const sx of [-1, 1])
    b.decor('box', [x + sx * 1.6, 1.45, zc], [0.2, 0.5, 0.2], 'accent', { glow: 0.9 });
  zn.goal({
    id: 'catalogue',
    kind: 'reach',
    p: [x, 1.5, zc - 2],
    s: [6, 3, 2.5],
    label: 'Reach the catalogue',
  });
  gate(zn, x, 0, z1 + 0.5, 4, 4.5, 'z', 'goal:catalogue');
  zn.page('c2-02-card-5', x + 10, TOP + 1, z0 + 2);
  for (const sx of [-1, 1])
    for (const zz of [z0 + 8, z1 - 8]) gaslamp(zn, x + sx * (R - 2.2), MID, zz, 2.8, -sx as 1 | -1);
  weed(zn, x - R + 1, TOP + 0.4, zc, 2, 5);
  weed(zn, x + R - 1, MID + 0.4, zc + 5, 2, 5);

  // the hidden reading room, off the middle gallery's east door
  {
    const rx = x + R + 4.5;
    b.plat(rx, MID, zc, 7, 8, { mat: 'dark' });
    b.solid({ p: [rx, MID + 3.6, zc], s: [7, 0.4, 8], mat: 'dark' });
    for (const sz of [-1, 1]) b.solid({ p: [rx, MID + 1.7, zc + sz * 4.2], s: [7, 3.4, 0.4], mat: 'base' });
    b.solid({ p: [rx + 3.7, MID + 1.7, zc], s: [0.4, 3.4, 8.8], mat: 'base' });
    bookcases(zn, rx + 3.1, MID, zc - 3.5, zc + 3.5, 3, -1, 13);
    b.decor('box', [rx, MID + 0.6, zc], [2, 0.1, 1.2], 'accent', { glow: 0.7 });
    b.trigger([rx, MID + 1.5, zc], [5, 3, 6], 'done:order');
    zn.goal({ id: 'order', kind: 'custom', optional: true, label: 'Find the hidden reading room' });
    zn.secret('c2-02-reading-room', [rx, MID + 1.5, zc], [5, 3, 6]);
  }
  zn.goal({
    id: 'cards',
    kind: 'pages',
    ids: ['c2-02-card-1', 'c2-02-card-2', 'c2-02-card-3', 'c2-02-card-4', 'c2-02-card-5', 'c2-02-card-6'],
    optional: true,
    label: 'Find the six catalogue cards',
  });

  // the line: along the gallery to the sluice, cut, down on the water to the middle gallery, the
  // counterweight, down to the floor, the catalogue, out
  zn.at(x, TOP, z0 + 1);
  zn.at(s1[0] + 1.2, TOP, s1[2] - 0.2, 'x', 0.9);
  zn.at(s1[0] - 1.4, TOP, s1[2] - 0.2, `until:${S1}`, 0.9);
  zn.at(s1[0] - 1.4, TOP, s1[2] + 0.4, 'nx', 0.9);
  zn.at(x, MID, zc, 'w', 1.4);
  zn.at(x + 2, MID, z1 - 6, undefined, 1);
  zn.at(x + 4.6, MID, z1 - 3.4, 'x', 0.8);
  zn.at(x + 3.2, MID, z1 - 3.4, `until:${S2}`, 0.8);
  zn.at(x + 3.2, MID, z1 - 5, 'nx', 0.9);
  zn.at(x + 3, 0, zc + 4, 'w', 1.4);
  zn.at(x, 0, zc - 2.5, undefined, 1);
  zn.at(x + 3, 0, zc + 3, undefined, 1);
  zn.at(x, 0, z1 + 1.5);
  zn.x = x;
  zn.y = 0;
  zn.z = z1 + 1;
  zn.checkpoint(z0 - 2, 0, TOP);
  zn.comms({
    id: 'c2-02-catalogue',
    who: 'bram',
    on: 'goal:catalogue',
    text: 'The First Line was run by one man. The page with his name is torn out. Of course it is.',
  });

  // ===== C. Out by the floor door ======================================================================
  {
    const zs = zn.z;
    lane(zn, 12, 6, { cp: true, mat: 'dark' });
    gaslamp(zn, zn.x + 2.6, zn.y, zs + 6, 3, -1);
  }

  densify(zn);
  zn.dressing = { districts: { rooftops: 0.2 }, density: 0.1, kerbs: false, details: [] };
  return zn.close({ w: 6 });
}
