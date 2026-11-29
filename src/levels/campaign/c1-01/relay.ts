/**
 * 1-1 LAST DELIVERY — zone 3: the Relay quarter.
 *
 * Down through the market under the signal spire, through the sorting office (the third postbox
 * is in its mail room), along the alley walls, up the stair tower and over the last roofs to the
 * court in front of the Relay office. Nothing in the level has moved but the runner — until the
 * court, where one of the statues wakes. Past it, the office door: the delivery, and the end of
 * the level.
 */
import { arena } from '../../kit/arena';
import { arcadeFront, awning, planter, postbox, stall, town, wallLantern, washing } from '../../kit/halcyon';
import { lane } from '../../kit/joins';
import { rooms } from '../../kit/rooms';
import { descent, shaft } from '../../kit/shaft';
import { hurdleRun } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { densify } from '../../kit/density';

const GROUND = -24;
const FIGHT = 'c1-01-statue';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-01-c', seed: 1103, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  // ===== A. The head of the quarter ==============================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 13, 14, 26);
    zn.pt(0, 0, z0 + 24);
    zn.z = z0 + 26;
    planter(zn, -5.4, 0, z0 + 8, 2, 6);
    planter(zn, 5.4, 0, z0 + 18, 2, 6);
    b.breakable('lamp', 5.6, 0, z0 + 5, {});
    b.breakable('bench', -5.4, 0, z0 + 18, { yaw: -Math.PI / 2 });
    zn.comms({
      id: 'c1-01-quarter',
      who: 'kite',
      on: 'zone:start',
      text: 'No signal up here either. The Relay office will know what is wrong.',
    });
  }

  // ===== B. Down into the quarter, and through the market =========================================
  c.stairs(3, -0.6);
  {
    const z0 = zn.z;
    hurdleRun(zn, {
      pattern: 'jsjs',
      dress: (kind, z, y) => {
        if (kind === 's') {
          b.decor('box', [zn.x, y + 2.5, z], [9.6, 0.1, 2.6], 'alt', { r: [0.12, 0, 0] });
          b.decor('box', [zn.x, y + 2.3, z + 1.25], [9.6, 0.3, 0.05], 'accent', { glow: 0.15 });
        } else
          for (const sx of [-3, -1, 1, 3]) b.decor('box', [zn.x + sx, y + 1.0, z], [1.2, 0.4, 0.5], 'dark');
      },
    });
    const len = zn.z - z0;
    for (const side of [-1, 1]) {
      b.plat(zn.x + side * 6.4, zn.y, z0 + len / 2, 3.8, len);
      for (let k = 0; k < 4; k++)
        stall(
          zn,
          zn.x + side * 6.3,
          zn.y,
          z0 + 5.5 + k * 13 + (side > 0 ? 6 : 0),
          3.2,
          (k + (side > 0 ? 1 : 0)) % 2 ? 'alt' : 'glass',
        );
    }
  }
  zn.corner(1, 12);

  // ===== C. The sorting office =====================================================================
  sortingOffice(zn);

  // ===== D. The alley walls, the stair tower, the last roofs ======================================
  c.wallChain();
  shaft(zn, { ledges: 5, w: 10 });
  c.gaps(3);
  c.doubleGap();
  // the well stair down to the court's level
  descent(zn, { ledges: 2, w: 10 });
  zn.corner(-1, 12);
  {
    const z0 = zn.z;
    lane(zn, 12, 12);
    arcadeFront(zn, zn.x - 6.3, z0, z0 + 12, zn.y, 4.6, 4);
    arcadeFront(zn, zn.x + 6.3, z0, z0 + 12, zn.y, 4.6, 4);
  }

  // ===== E. The court: one statue wakes ============================================================
  {
    const a = arena(zn, {
      fight: FIGHT,
      w: 26,
      d: 30,
      wallH: 6.5,
      exitGate: `fight:${FIGHT}:clear`,
      cover: [
        { x: -8, z: -6, w: 5, d: 1.2, h: 1.3 },
        { x: 8, z: -6, w: 5, d: 1.2, h: 1.3 },
        { x: -8, z: 7, w: 1.6, d: 1.6, h: 2.4, mat: 'base' },
        { x: 8, z: 7, w: 1.6, d: 1.6, h: 2.4, mat: 'base' },
      ],
      waves: [{ spawns: [{ kind: 'stalker', x: 0, z: 5, asleep: true, wake: 9 }] }],
      line: [
        [-4.5, -9],
        [-4.5, 9, undefined, 1.4],
      ],
    });
    // the statue's place: a paved round with a low kerb, and its empty twins on the plinths
    b.decor('pillar', a.at(0, 5, 0.03), [5.4, 0.06, 5.4], 'dark');
    b.decor('pillar', a.at(0, 5, 0.06), [4.6, 0.06, 4.6], 'base');
    for (const sx of [-8, 8]) {
      b.decor('box', a.at(sx, 7, 2.75), [0.9, 0.7, 0.9], 'dark');
      b.decor('orb', a.at(sx, 7, 3.5), [0.9, 0.9, 0.9], 'base');
    }
    for (const sx of [-12.6, 12.6]) {
      wallLantern(zn, a.x + sx, a.y + 3.4, a.z - 8, sx > 0 ? -1 : 1);
      wallLantern(zn, a.x + sx, a.y + 3.4, a.z + 8, sx > 0 ? -1 : 1);
    }
    planter(zn, a.x - 11, a.y, a.z, 1.6, 7);
    planter(zn, a.x + 11, a.y, a.z, 1.6, 7);
    zn.comms({
      id: 'c1-01-statue',
      who: 'kite',
      on: `fight:${FIGHT}:start`,
      text: 'That statue was facing the gate when I came in.',
    });
    zn.comms({
      id: 'c1-01-statue-down',
      who: 'kite',
      on: `fight:${FIGHT}:clear`,
      text: 'It moved. Statues do not move. Get inside.',
    });
  }

  // ===== F. The Relay office: the delivery =========================================================
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 9, 12, 18);
    zn.checkpoint(z0 + 3);
    zn.pt(0, 0, z0 + 12);
    zn.goal({
      id: 'c1-01-deliver',
      kind: 'reach',
      label: 'Deliver the parcel to the Relay office',
      p: [x, y + 2, z0 + 14.5],
      s: [10, 4, 3],
    });
    zn.comms({
      id: 'c1-01-desk',
      who: 'kite',
      on: 'goal:c1-01-deliver',
      text: 'Parcel for the Relay. Hello? Nobody is at the desk.',
    });
    // the office front: the door is the way on
    for (const sx of [-1, 1]) {
      b.decor('box', [x + sx * 5.2, y + 4.5, z0 + 17.2], [1.6, 9, 1.6], 'base');
      wallLantern(zn, x + sx * 4.4, y + 3.6, z0 + 16.3, -sx as 1 | -1);
      planter(zn, x + sx * 5, y, z0 + 8, 1.6, 5);
    }
    b.decor('box', [x, y + 9.5, z0 + 17.2], [13, 1.2, 2], 'dark');
    b.breakable('hangSign', x, y + 7.6, z0 + 16.2, { hang: 0.6 });
    zn.z = z0 + 16;
  }

  // levels-ch1a: the density pass (furniture, clutter and breakables along the line)
  densify(zn);
  zn.dressing = {
    districts: { colonnade: 1, rooftops: 0.5 },
    only: { colonnade: ['arcade', 'obelisk'], rooftops: ['mast'] },
    density: 0.55,
    details: ['metropolis', 'expanse'],
    flora: 1.5,
  };
  dressQuarter(zn);
  return zn.close({ w: 8 });
}

/**
 * The sorting office: a long hall the line runs straight through, and a mail room off it behind a
 * timber door, with the third postbox.
 */
function sortingOffice(zn: Zone) {
  const b = zn.b,
    z0 = zn.z;
  // a forecourt, then the hall
  b.plat(zn.x, zn.y, z0 + 4, 10, 8);
  zn.checkpoint(z0 + 3);
  zn.z = z0 + 8;
  const rs = rooms(zn, {
    rooms: [
      { id: 'hall', x: 0, z: 13.5, w: 8, d: 26, h: 4.4 },
      { id: 'mail', x: -9, z: 13.5, w: 8, d: 9, h: 4.4 },
    ],
    doors: [
      { room: 'hall', side: 's', w: 4, h: 3.6 },
      { room: 'hall', side: 'n', w: 4, h: 3.6 },
    ],
    connect: [{ a: 'hall', b: 'mail', side: 'r', at: 0, w: 2, h: 3.4, kind: 'door' }],
  });
  const hall = rs.room('hall'),
    mail = rs.room('mail');
  // sorting tables down the hall's left, pigeonholes on its walls, parcels
  for (let k = 0; k < 3; k++) {
    b.decor('box', hall.at(2.6, -8 + k * 8, 0.85), [1.4, 0.1, 4.4], 'dark');
    for (const e of [-1.8, 1.8]) b.decor('box', hall.at(2.6, -8 + k * 8 + e, 0.4), [1.2, 0.8, 0.14], 'dark');
    b.breakable('crate', hall.x + 2.6, hall.y + 0.9, hall.z - 8 + k * 8, {
      ground: hall.y + 0.9,
      scale: 0.6,
      yaw: k * 0.7,
    });
  }
  for (let k = 0; k < 5; k++)
    b.decor('box', hall.at(3.9, -10 + k * 5, 2.2), [0.16, 1.6, 3.4], k % 2 ? 'dark' : 'alt');
  for (const zz of [-9, 0, 9]) b.decor('box', hall.at(0, zz, 4.2), [0.5, 0.3, 0.5], 'accent', { glow: 0.9 });
  // the mail room: the postbox, sacks and crates
  postbox(zn, mail.x - 2.6, mail.y, mail.z);
  zn.page('c1-01-page-3', mail.x - 2.6, mail.y + 1, mail.z - 0.9);
  b.breakable('crate', mail.x + 1, mail.y, mail.z + 3.2, { yaw: 0.3 });
  b.breakable('crate', mail.x - 1.4, mail.y, mail.z + 3.3, { yaw: -0.3, scale: 0.8 });
  b.breakable('urn', mail.x - 3, mail.y, mail.z - 3.3, {});
  b.breakable('barrel', mail.x + 2.6, mail.y, mail.z - 3.2, {});
  b.decor('box', mail.at(0, 0, 4.2), [0.5, 0.3, 0.5], 'accent', { glow: 0.9 });
  // the line: straight through; the shard route calls at the postbox
  zn.at(...hall.at(-1, -11));
  zn.detour(
    [...hall.at(-1.5, 0), undefined, 0.9],
    [...mail.at(1.5, 0), undefined, 1],
    [...mail.at(-1.9, -0.9), undefined, 0.7],
    [...mail.at(1.5, 0), undefined, 1],
    [...hall.at(-1.5, 1.5), undefined, 1],
  );
  zn.at(...hall.at(-1, 11));
  zn.z = z0 + 8 + 0.5 + 26 + 0.5;
  // the office's front and back porches
  awning(zn, zn.x - 4.2, zn.y, z0 + 6.6, 3, 2, 1, 'alt');
}

/** A signal spire: a slim stone needle with gold rings and a lit tip (Halcyon's landmark). */
function spire(zn: Zone, x: number, z: number, base: number, h: number) {
  const b = zn.b;
  const n = Math.ceil(h / 18);
  for (let i = 0; i < n; i++) {
    const w = 5 - i * (3.4 / n);
    b.decor('box', [x, base + (h * (i + 0.5)) / n, z], [w, h / n, w], 'base');
    b.decor('box', [x, base + (h * (i + 1)) / n, z], [w + 0.7, 0.5, w + 0.7], 'accent', { glow: 0.5 });
  }
  b.decor('shard', [x, base + h + 5, z], [1.3, 7, 1.3], 'alt');
  b.decor('orb', [x, base + h + 12.4, z], [1.3, 1.3, 1.3], 'accent', { glow: 1 });
}

function dressQuarter(zn: Zone) {
  const g = GROUND;
  town(zn, { eaves: [-3, 5], domes: true, aqueductTop: 30 });
  spire(zn, zn.lineAt(70).x + 46, 70, g, 78);
  spire(zn, zn.lineAt(zn.z - 60).x - 48, zn.z - 60, g, 70);
  washing(zn, -6.8, 2, -6.8, 16, 2.7, 3);
  for (const zz of [1.5, 16.5]) zn.b.decor('box', [-6.8, 1.4, zz], [0.14, 2.8, 0.14], 'dark');
}
