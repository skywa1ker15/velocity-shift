/**
 * 1-7 SABLE — zone 2: the chase over the cathedral roof.
 *
 * Sable is waiting on the next roof. When Kite comes near she runs, as a runner runs: over the
 * roof gaps, across a plank she cuts behind her (Kite takes the wall), up the terraces, over a
 * long roof where she knocks a stack of crates down into the way, along a wall chain and up the
 * cathedral's flank onto the nave's ridge walk. On the ridge she stops once to look back: the
 * lead a runner needs to go out along the second flying buttress, where the level's shard sits
 * on the pinnacle. Through the crossing tower, down onto the glasshouse roof, whose panes give
 * way behind a runner who keeps moving, to the lantern at its end: she waits there, then shifts
 * down through it. The chase meter (combat/kinds/sable.ts) restarts the section from the last
 * checkpoint if Kite falls too far behind.
 */
import type { EnemySpawn } from '../../../campaign/contract';
import { planter, wallLantern } from '../../kit/halcyon';
import { lane } from '../../kit/joins';
import { gate } from '../../kit/parts';
import { giantSteps } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { dressDusk, follow, GROUND, type LinePt } from './dusk';

/** The chase's fight: Sable fires `done:c1-07-close` from it (the "stay close" objective). */
export const CHASE = 'c1-07';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-07-b', seed: 1702, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  const line: LinePt[] = [];

  // ===== A. The roof terrace where it starts =======================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 14, 14, 28);
    zn.pt(0, 0, z0 + 26);
    zn.z = z0 + 28;
    planter(zn, -5.4, 0, z0 + 10, 1.6, 5);
    planter(zn, 5.4, 0, z0 + 16, 1.6, 4);
    b.breakable('crate', 4.6, 0, z0 + 6, { yaw: 0.4 });
    b.breakable('barrel', -4.8, 0, z0 + 20);
    wallLantern(zn, -7.1, 2.6, z0 + 4, 1);
  }

  // ===== B. Roof to roof ===========================================================================
  follow(zn, line, () => c.gaps(3));

  // ===== C. The plank she cuts: the wall is the way ==================================================
  bridgeGap(zn, line);

  // ===== D. Up the terraces ========================================================================
  follow(zn, line, () => c.stairs(3));

  // ===== E. The long roof: she knocks the crates down into the way ===================================
  {
    const z0 = zn.z,
      y = zn.y;
    follow(zn, line, () => lane(zn, 46, 12, { cp: true }));
    // (her line drops them as she passes the middle; they land behind her, across the lane)
    line.splice(line.length - 1, 0, [zn.x, y, z0 + 14, 'drop'], [zn.x, y, z0 + 30]);
    line.push([zn.x, y, z0 + 26, 'obstacle:6.5:1.1:1.4']);
    // the main line hops what she dropped (a runner's vault takes it as well)
    zn.course.bot.splice(zn.course.bot.length - 1, 0, [zn.x, y, z0 + 24.2, 'j', 0.7]);
    b.breakable('crate', zn.x - 5, y, z0 + 8, { yaw: 0.2 });
    b.breakable('crate', zn.x - 5.4, y, z0 + 9.1, { yaw: -0.3, scale: 0.8 });
    b.breakable('urn', zn.x + 5, y, z0 + 36);
    wallLantern(zn, zn.x + 6.1, y + 2.4, z0 + 18, -1);
  }

  // ===== E2. length: more of her tricks ===============================================================
  // the drying lofts: she drops the shutter of the loft's arcade behind her; it jams at slide height
  shutterArcade(zn, line);
  // the chimney row: she knocks two chimney pots down into the way, one after the other
  chimneyRow(zn, line);
  // the bell scaffold: up its lifts of planking after her
  follow(zn, line, () => giantSteps(zn, 2, { w: 10 }));
  // the old roof: she stamps its rotten middle in as she crosses; the gable wall is the way
  rottenRoof(zn, line);
  // the transept's broken roofs: gap after gap, and the slates of the last give way
  follow(zn, line, () => c.gaps(4, 3.4));
  follow(zn, line, () => c.collapseRun(3));

  // ===== F. Between the chapter houses: the wall chain ================================================
  follow(zn, line, () => c.wallChain());

  // ===== G. Up the cathedral's flank ===================================================================
  follow(zn, line, () => giantSteps(zn, 2, { w: 10 }));

  // ===== H. The nave's ridge walk, the flying buttresses, the shard ======================================
  nave(zn, line);

  // ===== I. Down onto the glasshouse roof: the panes give way behind you ================================
  glasshouse(zn, line);

  // ===== the chase itself ==========================================================================
  const start = line[1];
  const spawn: EnemySpawn = {
    kind: 'sable',
    p: [start[0], start[1], start[2]],
    yaw: 0,
    role: 'chase',
    tally: false,
    line: line.slice(1),
  };
  zn.fight({
    id: CHASE,
    floors: [
      {
        id: 'roof',
        y: start[1],
        poly: [
          [start[0] - 2, start[2] - 2],
          [start[0] + 2, start[2] - 2],
          [start[0] + 2, start[2] + 2],
          [start[0] - 2, start[2] + 2],
        ],
      },
    ],
    waves: [{ spawns: [spawn] }],
  });
  zn.goal({ id: 'c1-07-chase', kind: 'clear', fight: CHASE, label: 'Keep Sable in sight' });
  zn.goal({ id: 'c1-07-close', kind: 'custom', optional: true, label: 'Never fall more than 20 m behind' });
  zn.comms({
    id: 'c1-07-run',
    who: 'sable',
    on: `boss:${CHASE}:run`,
    text: 'Relay sent a courier? Keep up, then.',
  });
  zn.comms({
    id: 'c1-07-bridge',
    who: 'dess',
    on: `boss:${CHASE}:bridge`,
    text: 'She cut the plank behind her. Take the wall.',
  });
  zn.comms({
    id: 'c1-07-shift',
    who: 'dess',
    on: `boss:${CHASE}:shift`,
    text: 'She shifted. Nobody shifts but Relay, Kite. Go after her.',
  });

  zn.dressing = {
    districts: { colonnade: 1 },
    only: { colonnade: ['arcade', 'obelisk'] },
    density: 0.5,
    details: ['expanse', 'metropolis'],
    flora: 0.8,
  };
  dressDusk(zn);
  return zn.close({ w: 6 });
}

/**
 * A wide gap with a plank across its middle and a wall along its left: Sable runs the plank and
 * cuts it once she is over; the line runs the wall.
 */
function bridgeGap(zn: Zone, line: LinePt[]) {
  const b = zn.b,
    y = zn.y,
    x = zn.x,
    z0 = zn.z;
  const run = 12,
    gap = 15,
    far = 16;
  b.plat(x, y, z0 + run / 2, 10, run);
  zn.checkpoint(z0 + 3);
  const E = z0 + run;
  b.plat(x, y, E + gap + far / 2, 10, far);
  // the wall: lit along its top, standing in the gap on the runner's left
  b.wall(x + 3.2, y - 2.5, E + gap / 2, 0.8, 9, gap + 6);
  b.strip([x + 2.75, y + 6.4, E + gap / 2], [0.06, 0.07, gap + 5], 0.9);
  // the plank: pivoted at its far end, it swings down and falls when she cuts it
  b.entity({
    type: 'structure',
    p: [x - 1.6, y - 0.2, E + gap],
    parts: [{ p: [0, 0, -gap / 2], s: [1.4, 0.4, gap], mat: 'dark' }],
    steps: [{ t: 0.7, rot: [1, 0, 0, -80], ease: 'in' }],
    on: `boss:${CHASE}:bridge`,
    warn: 0.8,
    fall: 1.6,
  });
  for (const zz of [E + 0.2, E + gap - 0.2]) b.decor('box', [x - 1.6, y + 0.4, zz], [1.8, 0.8, 0.3], 'dark');
  // the line: at the wall, along it, off onto the far roof
  zn.pt(1.7, 0, E - 4);
  zn.pt(1.7, 0, E - 1.1, 'j', 0.8);
  zn.pt(2.2, 1, E + 3);
  zn.pt(2.2, 0.8, E + 10);
  zn.pt(0.5, 0, E + gap + 4, undefined, 1.4);
  zn.pt(0, 0, E + gap + far - 2);
  // her line: straight over the plank; once over it, she cuts it
  line.push(
    [x - 1.6, y, z0 + 2],
    [x - 1.6, y, E - 0.5],
    [x - 1.6, y, E + gap + 1.5, 'fire:boss:' + CHASE + ':bridge'],
    [x, y, E + gap + far - 2],
  );
  zn.z = E + gap + far;
}

/**
 * length: the drying lofts' arcade. She runs in under it and pulls its shutter down behind her; it
 * jams a metre off the floor, so the way on is a slide under it.
 */
function shutterArcade(zn: Zone, line: LinePt[]) {
  const b = zn.b,
    y = zn.y,
    x = zn.x,
    z0 = zn.z;
  const L = 30;
  b.plat(x, y, z0 + L / 2, 10, L);
  zn.checkpoint(z0 + 3);
  const a0 = z0 + 8,
    a1 = z0 + 26;
  for (const sx of [-1, 1])
    b.solid({ p: [x + sx * 3.4, y + 2, (a0 + a1) / 2], s: [0.8, 4, a1 - a0], mat: 'base' });
  zn.noSupport.add(b.solid({ p: [x, y + 4.2, (a0 + a1) / 2], s: [7.6, 0.4, a1 - a0], mat: 'alt' }));
  for (let z = a0 + 2; z < a1; z += 4) b.decor('box', [x, y + 3.6, z], [6, 0.12, 0.12], 'dark');
  // hides and cloth hung to dry under the arcade
  for (let z = a0 + 4; z < a1 - 2; z += 5)
    for (const sx of [-1, 1])
      b.decor('box', [x + sx * 2.2, y + 2.6, z], [0.05, 1.4, 1.2], sx > 0 ? 'alt' : 'base');
  // the shutter: raised in its slot over the arcade's mouth, it drops to a metre off the floor
  const ev = `boss:${CHASE}:shutter`;
  b.entity({
    type: 'structure',
    p: [x, y + 3.8, a0 + 1.2],
    parts: [
      { p: [0, 0, 0], s: [6, 1.4, 0.3], mat: 'dark' },
      { p: [0, -0.68, -0.18], s: [6, 0.08, 0.08], mat: 'accent' },
    ],
    steps: [{ t: 0.4, move: [0, -2.05, 0], ease: 'in' }],
    on: ev,
    warn: 0.8,
  });
  zn.pt(0, 0, a0 - 2.6, 's');
  zn.pt(0, 0, a0 + 4, 'u');
  zn.pt(0, 0, z0 + L - 1);
  line.push([x, y, z0 + 1], [x, y, a0 + 3, 'fire:' + ev], [x, y, z0 + L - 1]);
  zn.z = z0 + L;
}

/** length: a row of chimney stacks along a roof; she knocks two pots down behind her. */
function chimneyRow(zn: Zone, line: LinePt[]) {
  const b = zn.b,
    y = zn.y,
    x = zn.x,
    z0 = zn.z;
  const L = 44;
  b.plat(x, y, z0 + L / 2, 11, L);
  zn.checkpoint(z0 + 3);
  for (let k = 0; k < 5; k++) {
    const sx = k % 2 ? -1 : 1;
    b.solid({ p: [x + sx * 4.2, y + 1.4, z0 + 6 + k * 8], s: [1.6, 2.8, 1.6], mat: 'base' });
    b.decor('box', [x + sx * 4.2, y + 3, z0 + 6 + k * 8], [1.9, 0.3, 1.9], 'dark');
  }
  line.push([x, y, z0 + 1], [x, y, z0 + 9, 'drop'], [x, y, z0 + 24, 'drop'], [x, y, z0 + L - 1]);
  line.push([x, y, z0 + 18, 'obstacle:5:0.9:1.2'], [x, y, z0 + 33, 'obstacle:5:0.9:1.2']);
  zn.pt(0, 0, z0 + 16.2, 'j', 0.7);
  zn.pt(0, 0, z0 + 31.2, 'j', 0.7);
  zn.pt(0, 0, z0 + L - 1);
  zn.z = z0 + L;
}

/**
 * length: the old roof, rotten in its middle. She runs straight over and stamps it in behind her;
 * the gable wall along its left is the way.
 */
function rottenRoof(zn: Zone, line: LinePt[]) {
  const b = zn.b,
    y = zn.y,
    x = zn.x,
    z0 = zn.z;
  const run = 12,
    gap = 14,
    far = 14;
  b.plat(x, y, z0 + run / 2, 10, run);
  zn.checkpoint(z0 + 3);
  const E = z0 + run;
  b.plat(x, y, E + gap + far / 2, 10, far);
  b.wall(x + 3.2, y - 2.5, E + gap / 2, 0.8, 9, gap + 6);
  b.strip([x + 2.75, y + 6.4, E + gap / 2], [0.06, 0.07, gap + 5], 0.9);
  const ev = `boss:${CHASE}:roof`;
  for (let k = 0; k < 4; k++)
    b.entity({
      type: 'collapse',
      p: [x - 1.6, y - 0.2, E + 1.75 + k * 3.5],
      s: [5.6, 0.4, 3.4],
      delay: 0.8,
      on: ev,
      mat: 'alt',
    });
  zn.pt(1.7, 0, E - 4);
  zn.pt(1.7, 0, E - 1.1, 'j', 0.8);
  zn.pt(2.2, 1, E + 3);
  zn.pt(2.2, 0.8, E + 9.5);
  zn.pt(0.5, 0, E + gap + 4, undefined, 1.4);
  zn.pt(0, 0, E + gap + far - 2);
  line.push(
    [x - 1.6, y, z0 + 2],
    [x - 1.6, y, E + 6, 'fire:' + ev],
    [x - 1.6, y, E + gap + 1.5],
    [x, y, E + gap + far - 2],
  );
  zn.z = E + gap + far;
}

/**
 * The nave: a ridge walk four metres wide over the roof slopes, three flying buttresses down to
 * pinnacles on the left, the crossing tower at its end. The shard is on the second pinnacle.
 */
function nave(zn: Zone, line: LinePt[]) {
  const b = zn.b,
    y = zn.y,
    x = zn.x,
    z0 = zn.z;
  const len = 74;
  b.plat(x, y, z0 + len / 2, 4.4, len, { mat: 'dark' });
  zn.checkpoint(z0 + 3, 0, y, [4.4, 6, 3]);
  // the roof slopes either side of the ridge (decoration: the walk is the ridge cap)
  for (const sx of [-1, 1]) {
    b.decor('box', [x + sx * 5.6, y - 3.6, z0 + len / 2], [7.6, 0.5, len - 2], 'alt', {
      r: [0, 0, sx * 0.78],
    });
    b.decor('box', [x + sx * 8.4, y - 6.6, z0 + len / 2], [0.6, 1.2, len - 2], 'dark');
  }
  // lit ribs along the ridge
  for (let z = z0 + 6; z < z0 + len - 2; z += 8)
    b.decor('box', [x, y + 0.03, z], [4, 0.04, 0.3], 'accent', { glow: 0.6 });
  // the buttresses: sloping arms from under the ridge's left edge down to pinnacles
  const bz = [z0 + 16, z0 + 36, z0 + 56];
  bz.forEach((zb, i) => {
    const top: [number, number, number] = [x + 3.4, y - 1.0, zb],
      foot: [number, number, number] = [x + 12, y - 5.2, zb];
    b.ramp(top, foot, 2.2, { h: 0.6, mat: 'base' });
    b.solid({ p: [x + 13.6, y - 5.2 - 0.5, zb], s: [3, 1, 3], mat: 'base' });
    b.decor('shard', [x + 13.6, y - 4.7, zb], [2.2, 3.4, 2.2], 'alt', { r: [0, Math.PI / 4, 0] });
    b.decor('box', [x + 13.6, y - 1.2, zb], [0.2, 2.2, 0.2], 'accent', { glow: 0.7 });
    if (i === 1) zn.shard(x + 13.6, y - 5.2 + 1.2, zb);
  });
  // the crossing tower: an arch over the walk
  const tz = z0 + len - 8;
  for (const sx of [-1, 1]) {
    b.solid({ p: [x + sx * 4.4, y + 5, tz], s: [3.4, 10, 6], mat: 'base' });
    b.decor('box', [x + sx * 4.4, y + 12, tz], [3.8, 4, 6.4], 'alt');
  }
  zn.noSupport.add(b.solid({ p: [x, y + 8.8, tz], s: [5.4, 2.4, 6], mat: 'base' }));
  b.decor('shard', [x, y + 16, tz], [8, 9, 8], 'alt', { r: [0, Math.PI / 4, 0] });
  wallLantern(zn, x - 2.6, y + 3.2, tz - 3.1, 1);
  wallLantern(zn, x + 2.6, y + 3.2, tz - 3.1, -1);
  // the main line along the ridge; hers stops once to look back, before the buttresses
  zn.pt(0, 0, z0 + 2, undefined, 1.2);
  zn.pt(0, 0, z0 + 30, undefined, 1.2);
  // the shard's detour: off the ridge, down the second buttress to its pinnacle, and back up
  {
    const zb = bz[1];
    zn.detour(
      [x + 1.4, y, zb - 2.5, undefined, 1.1],
      [x + 3.8, y - 1.0, zb, undefined, 0.9],
      [x + 11.2, y - 4.7, zb, undefined, 0.9],
      [x + 13.4, y - 5.2, zb, undefined, 0.8],
      [x + 11, y - 4.7, zb, undefined, 0.9],
      [x + 4.2, y - 1.2, zb, undefined, 0.9],
      [x + 3.6, y - 1.0, zb + 0.6, 'j', 0.8],
      [x + 0.6, y, zb + 3, undefined, 1.2],
    );
  }
  zn.pt(0, 0, z0 + len - 2, undefined, 1.2);
  // (and again under the crossing tower, where she turns to see who is still with her)
  line.push(
    [x, y, z0 + 2],
    [x, y, z0 + 12, 'wait'],
    [x, y, z0 + 30],
    [x, y, tz + 1, 'wait'],
    [x, y, z0 + len - 2],
  );
  zn.z = z0 + len;
}

/**
 * The glasshouse roof: a ramp down from the ridge, then panes over nothing that crack and drop a
 * moment after they are stood on, between iron ribs; the lantern at the far end, where she waits.
 */
function glasshouse(zn: Zone, line: LinePt[]) {
  const b = zn.b,
    x = zn.x;
  const y0 = zn.y,
    z0 = zn.z;
  const y = y0 - 3;
  // down the ramp to the roof
  b.ramp([x, y0, z0], [x, y, z0 + 10], 4.4, { h: 0.5, mat: 'dark' });
  b.plat(x, y, z0 + 14, 6, 8, { mat: 'dark' });
  zn.checkpoint(z0 + 12, 0, y, [6, 6, 3]);
  zn.pt(0, -3, z0 + 10, undefined, 1.2);
  // the panes: five rows over a void, iron ribs between them
  let z = z0 + 18;
  for (let k = 0; k < 5; k++) {
    b.entity({ type: 'collapse', p: [x, y - 0.15, z + 2.5], s: [4.4, 0.3, 5], delay: 0.9, mat: 'glass' });
    z += 5;
    if (k < 4) {
      b.solid({ p: [x, y - 0.2, z + 0.3], s: [6, 0.4, 0.6], mat: 'dark' });
      z += 0.6;
    }
  }
  // the iron frame either side, and the glass beyond it (decoration)
  for (const sx of [-1, 1]) {
    b.decor('box', [x + sx * 3, y - 0.3, (z0 + 18 + z) / 2], [0.4, 0.6, z - z0 - 18], 'dark');
    b.decor('box', [x + sx * 9, y - 3, (z0 + 18 + z) / 2], [12, 0.12, z - z0 - 18], 'glass', {
      r: [0, 0, sx * -0.42],
      glow: 0.15,
    });
  }
  // the lantern: a raised hatch at the end
  b.plat(x, y, z + 6, 9, 12, { mat: 'dark' });
  b.decor('ring', [x, y + 0.05, z + 7], [3, 0.1, 3], 'accent', { glow: 0.9, r: [Math.PI / 2, 0, 0] });
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) b.decor('box', [x + sx * 4, y + 2.5, z + 6 + sz * 5.4], [0.3, 5, 0.3], 'dark');
  b.decor('orb', [x, y + 6, z + 6], [8, 2.4, 11], 'glass', { glow: 0.2 });
  // the hatch's grille: it lifts once she has gone down through it
  gate(zn, x, y, z + 11.6, 6, 3.6, 'z', 'goal:c1-07-chase');
  zn.pt(0, -3, z + 2, undefined, 1.2);
  zn.pt(0, -3, z + 9, 'hold', 1.2);
  line.push([x, y0, z0 + 1], [x, y, z0 + 10], [x, y, z0 + 16], [x, y, z + 2], [x, y, z + 7, 'end']);
  zn.y = y;
  zn.z = z + 12;
}
