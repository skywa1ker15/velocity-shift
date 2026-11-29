/**
 * 1-7 SABLE — what its three zones share: Halcyon's upper town at dusk (the cathedral quarter),
 * and the way Sable's chase line is written down while the zone is built.
 */
import { house, town } from '../../kit/halcyon';
import type { Zone } from '../../kit/zone';

export const GROUND = -24;

/** A point of Sable's line: absolute, with her move tag (see combat/bosses/chaseLine). */
export type LinePt = [number, number, number, string?];

/**
 * Record the main-line waypoints that `fn` builds as Sable's line too (her line is the route a
 * runner takes: she runs it as the runner would, jumps where they jump). `tag` adds a tag to the
 * first of them.
 */
export function follow(zn: Zone, line: LinePt[], fn: () => void, tag?: string) {
  const bot = zn.course.bot;
  const n = bot.length;
  fn();
  for (let i = n; i < bot.length; i++) {
    const p = bot[i] as [number, number, number, string?] | { p: [number, number, number]; act?: string };
    const [x, y, z, act] = Array.isArray(p) ? p : [p.p[0], p.p[1], p.p[2], p.act];
    const tags: string[] = [];
    if (act && (act.split('+').includes('j') || act.split('+').includes('jj'))) tags.push('j');
    if (i === n && tag) tags.push(tag);
    line.push([x, y, z, tags.length ? tags.join('+') : undefined]);
  }
}

/** The upper town either side, taller houses, bell towers and the far aqueduct, at dusk. */
export function dressDusk(zn: Zone, o: { aqueduct?: number; from?: number } = {}) {
  town(zn, {
    from: o.from,
    setback: 22,
    eaves: [-2, 6],
    rows: 3,
    domes: true,
    towers: 150,
    aqueduct: o.aqueduct ?? 90,
    aqueductTop: 34,
  });
}

/** A roof the line crosses: a house under a floor slab (the slab is the walkable roof). */
export function roofHouse(zn: Zone, x: number, z0: number, z1: number, w: number, top: number, faces = 'lr') {
  house(zn, {
    x,
    z0,
    z1,
    w,
    top: top - 0.05,
    roof: 'flat',
    faces,
    rows: 3,
    chimney: (Math.round(z0) & 1) === 0,
  });
}
