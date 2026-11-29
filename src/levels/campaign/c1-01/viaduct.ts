/**
 * 1-1 LAST DELIVERY — zone 2: the tram viaduct.
 *
 * From the tram stop the line runs out along the old viaduct, high over the valley, toward the
 * Relay quarter on the far hill. A market lane under the roof garden (or the garden itself: the
 * shortcut), then the viaduct: a stalled tram to run along the roof of, spans that have fallen,
 * the cable tram whose cable fails as you cross, spans that fall behind you, a broken span to
 * clear with the air jump, and the climb between the abutment walls. Halfway across, the signal
 * dies.
 */
import { aqueduct, awning, gardenBed, pergola, postbox, stall, town, wallLantern } from '../../kit/halcyon';
import { lane } from '../../kit/joins';
import { canyon } from '../../kit/shaft';
import { hurdleRun, roofRun } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData, SolidDef } from '../../types';
import { densify } from '../../kit/density';

const GROUND = -30;

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-01-b', seed: 1102, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  // ===== A. The tram stop =======================================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 15, 18, 30);
    // the shelter, a bench, lamps, the second postbox
    awning(zn, -8.6, 0, z0 + 12, 9, 3.2, 1);
    b.breakable('bench', -7.2, 0, z0 + 10, { yaw: -Math.PI / 2 });
    b.breakable('bench', -7.2, 0, z0 + 14, { yaw: -Math.PI / 2 });
    b.breakable('lamp', 7.6, 0, z0 + 6, {});
    b.breakable('lamp', 7.6, 0, z0 + 22, {});
    b.breakable('hangSign', -5.2, 3.1, z0 + 12, { yaw: Math.PI / 2, hang: 0.5 });
    postbox(zn, 7.2, 0, z0 + 14);
    zn.page('c1-01-page-2', 7.2, 1, z0 + 13.1);
    zn.detour([6.6, 0, z0 + 12.6, undefined, 0.8]);
    // tram rails across the stop, running on toward the viaduct
    for (const sx of [-0.75, 0.75]) b.decor('box', [sx, 0.03, z0 + 15], [0.12, 0.06, 30], 'dark');
    zn.pt(0, 0, z0 + 19);
    zn.z = z0 + 30;
    zn.comms({
      id: 'c1-01-viaduct',
      who: 'dess',
      on: 'zone:start',
      text: 'Trams are stopped again. Take the viaduct on foot. The Relay is across the valley.',
    });
  }

  // ===== B. The market lane, and the roof garden over it (the shortcut) ===========================
  marketAndGarden(zn);
  zn.corner(-1, 12);

  // ===== C. Out onto the viaduct: the stalled tram ===============================================
  viaduct(zn, () => {
    const z0 = zn.z;
    const cars = roofRun(zn, 3, { w: 3, h: 2.1, len: 9, gap: 2.2, floorW: 9, mat: 'alt' });
    for (const cz of cars) tramCar(zn, zn.x, zn.y, cz, 9, 2.1);
    b.prompt(
      [zn.x, zn.y + 1.5, z0 + 5],
      [9, 4, 6],
      'jump',
      'Run at the tram and jump: catch the roof and climb',
    );
  });

  // ===== D. Fallen spans, then the old toll fork: the low deck or the footbridge =====================
  viaduct(zn, () => c.gaps(3));
  viaduct(zn, () => c.splitRoute());

  // ===== E. The signal dies =======================================================================
  viaduct(zn, () => {
    const z0 = zn.z;
    lane(zn, 22, 9, { cp: true });
    zn.comms({
      id: 'c1-01-static',
      who: 'dess',
      at: { p: [zn.x, zn.y + 2, z0 + 8], s: [9, 5, 6] },
      text: 'Kite, the sky just... are you seeing this? Your signal is breaking up. Kite?',
    });
    zn.comms({
      id: 'c1-01-alone',
      who: 'kite',
      at: { p: [zn.x, zn.y + 2, z0 + 19], s: [9, 5, 4] },
      text: 'Dess? Dess. Nothing. Dead air. Keep moving.',
    });
  });

  // ===== E1. The lifting span: it comes down as you reach it =======================================
  viaduct(zn, () => c.drawbridge());

  // ===== E2. The watch gate: its two walls, with the deck between them long gone ====================
  viaduct(zn, () => c.wallChain());

  // ===== F. The cable tram: the cable fails as you cross ===========================================
  cableTram(zn);

  // ===== G. Spans that fall behind you, then the broken span ========================================
  viaduct(zn, () => c.collapseRun(5));
  viaduct(zn, () => {
    const z0 = zn.z;
    b.prompt(
      [zn.x, zn.y + 1.5, z0 + 8],
      [10, 4, 8],
      'jump',
      'A whole span is gone: jump, then jump again in the air',
    );
    c.doubleGap();
  });
  // a span that has dropped at its far end: slide down it
  c.chute(6, 26);
  zn.corner(1, 12);

  // ===== H. The abutment: wall to wall up to the Relay quarter =====================================
  {
    const z0 = zn.z;
    b.prompt(
      [zn.x, zn.y + 1.5, z0 + 3],
      [10, 4, 6],
      'jump',
      'Wall to wall: every run and kick-off carries you higher',
    );
    canyon(zn, 4);
    lane(zn, 12, 10, { cp: true });
    wallLantern(zn, zn.x - 4.9, zn.y + 3, zn.z - 6, 1);
    b.decor('box', [zn.x - 4.9, zn.y + 1.6, zn.z - 6], [0.16, 3.2, 0.16], 'dark');
  }

  // levels-ch1a: the density pass (furniture, clutter and breakables along the line)
  densify(zn);
  zn.dressing = {
    districts: { colonnade: 1, rooftops: 0.5 },
    only: { colonnade: ['arcade', 'obelisk'], rooftops: ['mast'] },
    density: 0.35,
    details: ['metropolis'],
    flora: 1.5,
  };
  dressValley(zn);
  return zn.close({ w: 8 });
}

/**
 * Lay what `fn` builds as viaduct: its floors are carried on stone piers with arches between them
 * (not on solid bodies), and get a parapet, the tram rails and the catenary masts.
 */
function viaduct(zn: Zone, fn: () => void) {
  const b = zn.b;
  const from = b.data.solids.length;
  fn();
  const added = b.data.solids.slice(from);
  for (const s of added) {
    if (s.q || s.r || s.wallrun) continue;
    const [w, h, d] = s.s;
    if (h > 1.2 || w < 5 || d < 5) continue; // floors only
    zn.noSupport.add(s);
    viaductSpan(zn, s);
  }
}

/** Piers, spandrels, parapets, rails and a mast for one span of deck. */
function viaductSpan(zn: Zone, s: SolidDef) {
  const b = zn.b,
    g = zn.ground;
  const [x, yc, zc] = s.p,
    [w, h, d] = s.s;
  const top = yc + h / 2,
    under = yc - h / 2;
  const z0 = zc - d / 2,
    z1 = zc + d / 2;
  // piers: one under each end of a long span, one under the middle of a short one
  const at = d >= 16 ? [z0 + 2.2, z1 - 2.2] : [zc];
  for (const pz of at) {
    const total = under - g;
    const stages = Math.max(1, Math.ceil(total / 20));
    for (let k = 0; k < stages; k++)
      b.decor('box', [x, g + (total * (k + 0.5)) / stages, pz], [w - 1.4, total / stages, 3.4], 'base');
    b.decor('box', [x, under - 0.35, pz], [w - 0.6, 0.7, 4.4], 'dark');
    // the springing of the arches either side
    for (const e of [-1, 1])
      for (let k = 0; k < 2; k++)
        b.decor(
          'box',
          [x, under - 0.9 - k * 0.9, pz + e * (2.6 + (1 - k) * 1.1)],
          [w - 1.6, 0.9, 1.6 - k * 0.2],
          'base',
        );
  }
  // parapets and their cap stones
  for (const sx of [-1, 1]) {
    b.decor('box', [x + sx * (w / 2 - 0.18), top + 0.3, zc], [0.36, 0.6, d], 'base');
    b.decor('box', [x + sx * (w / 2 - 0.18), top + 0.64, zc], [0.5, 0.08, d], 'dark');
  }
  // tram rails
  for (const sx of [-0.75, 0.75]) b.decor('box', [x + sx, top + 0.03, zc], [0.12, 0.06, d], 'dark');
  // a catenary mast with its arm and lamp
  if (d >= 12) {
    b.decor('box', [x + w / 2 + 0.25, top + 3.2, zc], [0.22, 6.4, 0.22], 'dark');
    b.decor('box', [x + w / 2 - 1.2, top + 6.2, zc], [3, 0.12, 0.12], 'dark');
    b.decor('box', [x + w / 2 + 0.25, top + 6.6, zc], [0.4, 0.4, 0.4], 'accent', { glow: 0.8 });
    b.decor('box', [x + w / 2 + 0.25, under - 1.2, zc], [0.5, 2.4, 0.5], 'dark');
  }
}

/** A tram car's looks, on a block `len` long and `h` high that the runner crosses the roof of. */
function tramCar(zn: Zone, x: number, y: number, zc: number, len: number, h: number) {
  const b = zn.b;
  // a window band along each side, a livery stripe, the roof's rails and the pantograph
  for (const sx of [-1, 1]) {
    b.decor('box', [x + sx * 1.52, y + h * 0.62, zc], [0.06, h * 0.34, len - 1.2], 'glass');
    b.decor('box', [x + sx * 1.52, y + h * 0.3, zc], [0.06, 0.16, len - 0.3], 'accent', { glow: 0.3 });
    b.decor('box', [x + sx * 1.3, y + h + 0.06, zc], [0.1, 0.12, len - 0.6], 'dark');
  }
  for (const e of [-1, 1])
    b.decor('box', [x, y + h * 0.62, zc + e * (len / 2 + 0.02)], [2.2, h * 0.34, 0.06], 'glass');
  b.decor('box', [x, y + 0.14, zc], [2.6, 0.28, len - 1.4], 'dark');
}

/**
 * The market lane: stalls either side, awnings to slide under and crates to vault. Over it, on the
 * runner's left, the roof garden: two giant steps up from the lane's start, a clear run through
 * the pergola and the beds, and a drop back to the lane at the far end. Faster, and the level's
 * optional shortcut.
 */
function marketAndGarden(zn: Zone) {
  const b = zn.b,
    x = zn.x,
    y = zn.y,
    z0 = zn.z;
  // the garden block stands against the lane's left edge: x from 4.5 to 12.5
  const gx = x + 8.5;
  const ax = x + 7; // the line up onto it, from the tram stop's floor
  zn.alternative(
    [
      // up the two giant steps (run at each and jump 2.7 m short of its face), along the garden,
      // and off its side back down to the lane past the last stall
      [ax, y, z0 - 8, undefined, 1.2],
      [ax, y, z0 - 2.7, 'j', 0.6],
      [ax, y + 2, z0 + 1.2, undefined, 1],
      [ax, y + 2, z0 + 3.3, 'j', 0.6],
      [gx, y + 4, z0 + 9.5, undefined, 1.2],
      [gx, y + 4, z0 + 30, undefined, 1.5],
      [x + 6.2, y + 4, z0 + 40, undefined, 1.2],
      [x + 1.5, y, z0 + 49.5, undefined, 2],
    ],
    () => {
      hurdleRun(zn, {
        pattern: 'sjsj',
        dress: (kind, z, yy) => {
          if (kind === 's') {
            // an awning's pole across the lane, cloth hanging from it
            b.decor('box', [x, yy + 2.5, z], [9.6, 0.1, 2.6], 'glass', { r: [0.12, 0, 0] });
            b.decor('box', [x, yy + 2.3, z + 1.25], [9.6, 0.3, 0.05], 'accent', { glow: 0.15 });
          } else {
            // a row of crates and sacks
            for (const sx of [-3, -1, 1, 3]) b.decor('box', [x + sx, yy + 1.0, z], [1.2, 0.4, 0.5], 'dark');
          }
        },
      });
    },
  );
  const len = zn.z - z0;
  // stalls along the right of the lane
  for (let k = 0; k < 4; k++) stall(zn, x - 6.3, y, z0 + 8 + k * 13, 3.2, k % 2 ? 'alt' : 'glass');
  b.plat(x - 6.4, y, z0 + len / 2, 3.8, len);
  // the garden: two giant steps up, then the deck (the roof of the block beside the lane)
  b.plat(gx, y + 2, z0 + 3, 8, 6, { h: 2 });
  b.plat(gx, y + 4, z0 + 25, 8, 38, { h: 2 });
  pergola(zn, gx, y + 4, z0 + 17, 6, 9);
  gardenBed(zn, gx - 2.7, y + 4, z0 + 31, 2.2, 7, 2);
  gardenBed(zn, gx + 2.7, y + 4, z0 + 36, 2.2, 7, 5);
  gardenBed(zn, gx + 2.7, y + 4, z0 + 9.5, 2.2, 4, 1);
  b.breakable('urn', gx - 3, y + 4, z0 + 24, {});
  b.breakable('urn', gx + 3, y + 4, z0 + 42, { scale: 0.9 });
  b.breakable('bench', gx + 3.2, y + 4, z0 + 26, { yaw: Math.PI / 2 });
  // the optional objective and the hidden-route marker
  zn.goal({
    id: 'c1-01-garden',
    kind: 'reach',
    optional: true,
    label: 'Find the roof-garden shortcut',
    p: [gx, y + 5.5, z0 + 26],
    s: [8, 3, 30],
  });
  b.shortcut('c1-01-garden', [gx, y + 5.5, z0 + 26], [8, 3, 30], true);
  b.strip([ax, y + 0.03, z0 - 3], [0.25, 0.05, 2.4], 0.8);
}

/**
 * The cable tram. The viaduct is down for twenty-six metres; a cable strung between two masts
 * carries two cars across the gap. The first holds. The second lurches when you land on it (its
 * cable is failing) and falls away a moment later: cross it and jump.
 */
function cableTram(zn: Zone) {
  const b = zn.b,
    x = zn.x,
    y = zn.y,
    z0 = zn.z;
  // near deck (14 m), the gap with the two cars, far deck (14 m)
  viaduct(zn, () => b.plat(x, y, z0 + 7, 9, 14));
  zn.checkpoint(z0 + 3);
  const g0 = z0 + 14; // the near edge
  const car = 7,
    gap = 3.5;
  const c1 = g0 + gap + car / 2,
    c2 = c1 + car + gap,
    g1 = c2 + car / 2 + gap; // the far edge
  viaduct(zn, () => b.plat(x, y, g1 + 7, 9, 14));
  // the first car hangs sound: a fixed platform (its roof is level with the deck); it hangs from
  // the cable, so it gets no pier
  zn.noSupport.add(
    b.entity({ type: 'mover', s: [3.2, 1, car], path: [[x, y - 0.5, c1]], speed: 1, mat: 'alt' }),
  );
  // the second: lurches under you, then falls
  const ev = 'ev-' + zn.uid('cable');
  b.trigger([x, y + 2, c2], [3.6, 4, car], ev);
  b.entity({
    type: 'structure',
    id: ev,
    on: ev,
    p: [x, y, c2],
    warn: 0.9,
    steps: [{ t: 0.5, rot: [0, 0, 1, 9], ease: 'in' }],
    fall: 2.6,
    parts: [
      { p: [0, -0.5, 0], s: [3.2, 1, car], mat: 'alt' },
      { p: [0, -1.9, 0], s: [2.8, 1.8, car - 0.6], mat: 'dark' },
      // hangers at the roof's corners and a yoke over head height (the middle stays clear to run)
      { p: [-1.5, 2.2, -car / 2 + 0.5], s: [0.14, 4.4, 0.14], mat: 'dark' },
      { p: [1.5, 2.2, -car / 2 + 0.5], s: [0.14, 4.4, 0.14], mat: 'dark' },
      { p: [-1.5, 2.2, car / 2 - 0.5], s: [0.14, 4.4, 0.14], mat: 'dark' },
      { p: [1.5, 2.2, car / 2 - 0.5], s: [0.14, 4.4, 0.14], mat: 'dark' },
      { p: [0, 4.5, -car / 2 + 0.5], s: [3.14, 0.16, 0.16], mat: 'dark' },
      { p: [0, 4.5, car / 2 - 0.5], s: [3.14, 0.16, 0.16], mat: 'dark' },
    ],
  });
  // the masts, the cable, the first car's body and hangers
  const cableY = y + 4.8;
  for (const mz of [g0 - 1.2, g1 + 1.2]) {
    for (const sx of [-1, 1]) b.decor('box', [x + sx * 2.4, y + 3, mz], [0.4, 6, 0.4], 'dark');
    b.decor('box', [x, y + 6.1, mz], [5.4, 0.4, 0.5], 'dark');
    b.decor('box', [x, y + 5.6, mz], [0.5, 0.5, 0.5], 'accent', { glow: 0.9 });
  }
  b.decor('box', [x, cableY, (g0 + g1) / 2], [0.09, 0.09, g1 - g0 + 2.4], 'dark');
  b.decor('box', [x, y - 1.9, c1], [2.8, 1.8, car - 0.6], 'dark');
  for (const e of [-1, 1]) {
    for (const sx of [-1.5, 1.5])
      b.decor('box', [x + sx, y + 2.2, c1 + e * (car / 2 - 0.5)], [0.14, 4.4, 0.14], 'dark');
    b.decor('box', [x, y + 4.5, c1 + e * (car / 2 - 0.5)], [3.14, 0.16, 0.16], 'dark');
  }
  for (const sx of [-1, 1]) b.decor('box', [x + sx * 1.44, y - 1.6, c1], [0.06, 0.7, car - 1.6], 'glass');
  b.prompt([x, y + 1.5, g0 - 5], [9, 4, 6], 'jump', 'The cable is failing. Do not stop on the second car');
  // the line: three jumps, each 1.4 m short of an edge
  zn.pt(0, 0, g0 - 1.4, 'j', 0.6);
  zn.pt(0, 0, c1 + car / 2 - 1.4, 'j', 0.6);
  zn.pt(0, 0, c2 + car / 2 - 1.4, 'j', 0.6);
  zn.pt(0, 0, g1 + 12);
  zn.z = g1 + 14;
}

/**
 * The valley round the viaduct: the old town by the tram stop, then its roofs falling away far
 * below the spans, towers and cypresses, and the aqueduct keeping pace on the right.
 */
function dressValley(zn: Zone) {
  const g = GROUND;
  // the old town, level with the stop and the market
  town(zn, { from: -12, to: 100, eaves: [-2, 4], aqueduct: 0, towers: 0 });
  // under the viaduct: the lower town's roofs, well below the deck
  town(zn, {
    from: 120,
    to: zn.z + 30,
    setback: 17,
    eaves: [g + 9 - zn.y, g + 19 - zn.y],
    towers: 170,
    aqueduct: 0,
  });
  aqueduct(zn, -78, 130, -78, zn.z - 40, zn.lineAt(300).y + 13, Math.round((zn.z - 170) / 30), 6);
}
