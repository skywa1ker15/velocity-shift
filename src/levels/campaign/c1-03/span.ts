/**
 * 1-3 AQUEDUCT RUN — zone 2: the long span.
 *
 * The middle of the valley, the deck at its highest. Through the old distribution house (the
 * channel runs under its arcade), past a pair of sluices, over a span that crumbles, along the wall
 * where the floor has gone, and on to the third pier. There the channel's right lip has a notch:
 * drop through it into the dry overflow pipe below the deck (the level's shard), out through its
 * hatch onto the maintenance gantry, the slower lower route with the workmen's cache on it, and up
 * the next pier back into the channel. The main line stays in the water: two more sluices and a
 * slide over a broken span. Riding the whole main channel here, without leaving the water, is the
 * level's first optional objective.
 */
import {
  AQ,
  aqueductPiers,
  cascade,
  channel,
  covered,
  crumbling,
  DECK_W,
  gantry,
  GANTRY,
  masonry,
  pierSteps,
  weirs,
} from '../../kit/water';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { lamps, pierHouse } from './intake';
import { hillTown, valley } from './valley';

const GROUND = -70;

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-03-b', seed: 1302, ground: GROUND });
  const b = zn.b;
  zn.campaign.killY = -14;
  const ride: string[] = [];
  const rides = (n: number) => {
    const out: string[] = [];
    for (let i = 0; i < n; i++) out.push(`c1-03-ride-${ride.length + i}`);
    ride.push(...out);
    return out;
  };

  zn.comms({
    id: 'c1-03-mid',
    who: 'dess',
    on: 'zone:start',
    text: 'Halfway. The piers are numbered. At the third, the old overflow pipes run dry.',
  });

  // ===== A. Into the distribution house: the channel under its arcade ==========================
  const aq0 = zn.z - 6;
  zn.z = aq0;
  aqueductPiers(zn, () => {
    channel(zn, 22, { cp: true, ride: rides(1), debris: [{ at: 13, kind: 's' }] });
    covered(zn, () => channel(zn, 30, { ride: rides(2) }));
    // ===== B. A pair of sluices ==================================================================
    {
      const z0 = zn.z;
      channel(zn, 44, {
        cp: true,
        ride: rides(2),
        surges: [
          { at: 15, from: 1, rest: 2.4 },
          { at: 30, from: -1, rest: 2.4, phase: 1.1 },
        ],
        line: false,
      });
      zn.pt(0, 0, z0 + 7, 'g', 1.2);
      zn.pt(0, 0, z0 + 22, 'g', 1.2);
      zn.pt(0, 0, z0 + 43);
    }
  });
  // ===== C. Up the weirs, a span that crumbles, then the wall where the floor has gone =============
  aqueductPiers(zn, () => {
    zn.checkpoint(zn.z + 2, 0, zn.y, [AQ.iw, 5, 3]);
    b.prompt(
      [zn.x, zn.y + 1.5, zn.z + 4],
      [AQ.iw, 4, 6],
      'jump',
      'The channel climbs: run at each lip and jump',
    );
    weirs(zn, 3);
    channel(zn, 14, { ride: rides(1) });
    crumbling(zn, 4);
    channel(zn, 34, { cp: true, gone: { at: 12, len: 11, side: -1 }, ride: rides(2) });
    channel(zn, 16, { ride: rides(1), debris: [{ at: 8, kind: 'j' }] });
  });

  // ===== D. The third pier: the overflow pipe (the shard) and the lower route ===================
  const deck = zn.y;
  const z0 = zn.z;
  const notchAt = 8; // from z0: the notch in the right lip over the pipe
  const pipeZ = z0 + notchAt;
  // the lower route: gantry from under the pipe to the next pier, its steps back up
  const gz0 = z0 + 2,
    gz1 = z0 + 46;
  const g = gantry(zn, { side: -1, z0: gz0, z1: gz1, deckTop: deck, wide: 3.4 });
  pierSteps(zn, -1, gz1, deck);
  const gx = g.x;
  const sx = zn.x - GANTRY.off;
  // the overflow pipe: a barrel-roofed stub out from the deck's right side, three metres down; its
  // floor ends short of its broken mouth, over the gantry's work platform
  const py = deck - 3.2;
  const pIn = zn.x - DECK_W / 2 - 0.05,
    pEnd = pIn - 5.6,
    pOut = pIn - 7.6;
  zn.noSupport.add(
    b.solid({ p: [(pIn + pEnd) / 2, py - 0.2, pipeZ], s: [pIn - pEnd, 0.4, 3.4], mat: 'dark' }),
  );
  // its walls and roof (decoration: the way in is through the broken roof by the notch)
  for (const e of [-1, 1])
    b.decor('box', [(pIn + pOut) / 2, py + 1.3, pipeZ + e * 1.85], [Math.abs(pIn - pOut), 2.6, 0.3], 'base');
  b.decor('box', [(pIn - 2 + pOut) / 2, py + 2.75, pipeZ], [pIn - 2 - pOut, 0.3, 4], 'base');
  b.decor('ring', [pOut, py + 1.3, pipeZ], [3.6, 3.6, 0.5], 'dark', { r: [0, Math.PI / 2, 0] });
  // hangers carry it from the deck's side
  for (const e of [-1, 1]) b.decor('box', [pIn - 0.12, py + 1.4, pipeZ + e * 1.4], [0.22, 3.2, 0.22], 'dark');
  // a trickle of old water, a dead lamp, and the shard on a ledge of silt
  b.decor('box', [(pIn + pEnd) / 2, py + 0.03, pipeZ], [pIn - pEnd, 0.04, 0.8], 'glass', { glow: 0.05 });
  b.decor('box', [pIn - 4, py + 0.3, pipeZ], [1.2, 0.6, 1.4], 'alt');
  zn.shard(pIn - 4, py + 1.5, pipeZ);
  zn.secret('c1-03-pipe', [(pIn + pOut) / 2, py + 1.3, pipeZ], [Math.abs(pIn - pOut) - 1, 2.4, 3]);
  zn.comms({
    id: 'c1-03-shard',
    who: 'dess',
    on: 'shard',
    text: 'Another one of those? Keep it safe. I am starting to think they matter.',
  });
  // the workmen's cache on the wide platform under the hatch: crates, a strongbox, a page
  for (const [dx, dz, k] of [
    [-2.4, 3, 'crate'],
    [-3, 4.2, 'crate'],
    [-1.6, -3, 'barrel'],
    [-2.6, 9, 'crate'],
    [-3.2, 14, 'barrel'],
    [-1.8, 22, 'crate'],
  ] as const)
    b.breakable(k, gx + dx + 2.6, g.y, pipeZ + dz, { yaw: dz * 0.3 });
  b.decor('box', [gx - 1.4, g.y + 0.4, pipeZ + 6.5], [1.2, 0.8, 0.8], 'accent', { glow: 0.3 });
  b.decor('box', [gx - 1.4, g.y + 0.82, pipeZ + 6.5], [1.3, 0.06, 0.9], 'dark');
  zn.page('c1-03-page-cache', gx - 1.4, g.y + 1.2, pipeZ + 6.5);
  zn.goal({
    id: 'c1-03-cache',
    kind: 'reach',
    optional: true,
    label: 'Find the lower-route cache',
    p: [gx - 1, g.y + 1.2, pipeZ + 6.5],
    s: [3, 2.4, 4],
  });
  zn.secret('c1-03-cache', [gx - 1, g.y + 1.2, pipeZ + 6.5], [3, 2.4, 4]);
  for (let k = 0; k < 4; k++) {
    b.decor('box', [gx + 1.6, g.y + 2.4, gz0 + 8 + k * 14], [0.05, 0.6, 0.05], 'dark');
    b.decor('box', [gx + 1.6, g.y + 1.9, gz0 + 8 + k * 14], [0.28, 0.36, 0.28], 'accent', { glow: 0.8 });
  }

  // the main line above: the channel on, two more sluices, the slide over the broken span
  const reentry = gz1 + 2 * 5 + 2.5; // the top pier step
  zn.alternative(
    [
      [zn.x - 1.4, deck, pipeZ - 4, undefined, 1],
      [zn.x - 2.5, deck, pipeZ, undefined, 0.8],
      [pIn - 1.2, deck, pipeZ, undefined, 0.8],
      [pIn - 2.8, py, pipeZ, undefined, 1],
      [pIn - 4, py, pipeZ + 0.6, undefined, 0.7],
      [pIn - 4.9, py, pipeZ, undefined, 0.9],
      [pEnd + 0.4, py, pipeZ + 0.6, undefined, 0.8],
      [gx - 1.2, g.y, pipeZ + 3, undefined, 1.2],
      [gx - 1.2, g.y, pipeZ + 6.5, undefined, 1],
      [sx, g.y, gz1 - 8, undefined, 1.2],
      [sx, g.y, gz1 - 2.7, 'j', 0.6],
      [sx, g.y + 2, gz1 + 2.2, undefined, 1.1],
      [sx, g.y + 2, gz1 + 5 - 2.7, 'j', 0.6],
      [sx, g.y + 4, gz1 + 5 + 2.2, undefined, 1.1],
      [sx, g.y + 4, gz1 + 10 - 2.7, 'j', 0.6],
      [sx, g.y + 6, reentry, undefined, 1.1],
      [sx + 1.4, deck, reentry + 1, undefined, 1],
      [zn.x - 1.2, deck, reentry + 1.4, undefined, 1],
    ],
    () =>
      aqueductPiers(zn, () => {
        channel(zn, 20, {
          cp: true,
          ride: rides(1),
          breaches: [{ side: -1, at: notchAt, w: 2.6 }],
        });
        channel(zn, 44, {
          ride: rides(2),
          breaches: [{ side: -1, at: reentry + 1.2 - (z0 + 20), w: 4.4 }],
          surges: [{ at: 14, from: 1, rest: 2.4 }],
          line: false,
        });
        zn.pt(0, 0, z0 + 20 + 6, 'g', 1.2);
        zn.pt(0, 0, z0 + 63);
      }),
  );
  aqueductPiers(zn, () => {
    cascade(zn, 5, 22, { leap: { gap: 7, drop: 2.5, len: 16 } });
    // ===== E. Masonry going off the edges, the run to the next pier house ========================
    {
      const zz = zn.z;
      channel(zn, 36, { cp: true, ride: rides(2) });
      lamps(zn, zz, 36);
      const ev = 'ev-' + zn.uid('masonry');
      b.trigger([zn.x, zn.y + 1.5, zz + 6], [AQ.iw, 4, 2], ev);
      for (let k = 0; k < 4; k++)
        masonry(
          zn,
          zn.x + (k % 2 ? 1 : -1) * (DECK_W / 2 + 0.9),
          zn.y - 0.2,
          zz + 12 + k * 6,
          ev,
          0.2 + k * 0.45,
        );
    }
  });
  zn.goal({
    id: 'c1-03-channel',
    kind: 'switches',
    optional: true,
    label: 'Ride the whole main channel without leaving the water',
    ids: ride,
  });
  zn.goal({
    id: 'c1-03-b-span',
    kind: 'reach',
    label: 'Reach the upper sluice before the spans fall',
    p: [zn.x, zn.y + 1.5, zn.z - 4],
    s: [AQ.iw, 4, 4],
  });
  pierHouse(zn);

  valley(zn, aq0, zn.z + 60, { river: aq0 + 150 });
  hillTown(zn, 150, 230, zn.z - 80, zn.z + 40, -30, { tower: true });
  zn.dressing = { density: 0, kerbs: true, flora: 0.6 };
  return zn.close({ w: 5.4 });
}
