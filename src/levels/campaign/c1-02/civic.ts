/**
 * 1-2 STATUES DON'T BLINK — what its three zones share: the civic quarter's arcades and the town
 * round them.
 */
import { arcadeFront, town } from '../../kit/halcyon';
import type { Zone } from '../../kit/zone';

export const GROUND = -20;

/**
 * Give what `fn` builds an arcade either side: a colonnade standing on each floor's edges, with
 * its entablature overhead. Floors only (walls, steps and blocks are left as they are).
 */
export function arcaded(zn: Zone, fn: () => void, o: { every?: number } = {}) {
  const b = zn.b;
  const from = b.data.solids.length;
  fn();
  for (const s of b.data.solids.slice(from)) {
    if (s.q || s.r || s.wallrun) continue;
    const [w, h, d] = s.s;
    if (h > 1.2 || w < 8 || d < 8) continue;
    const top = s.p[1] + h / 2;
    for (const sx of [-1, 1])
      arcadeFront(
        zn,
        s.p[0] + sx * (w / 2 + 0.55),
        s.p[2] - d / 2 + 0.6,
        s.p[2] + d / 2 - 0.6,
        top,
        4.8,
        o.every ?? 4.4,
      );
  }
}

/** The civic quarter beside the line: taller houses, domes, towers, the aqueduct ahead. */
export function dressCivic(zn: Zone, o: { aqueduct?: number } = {}) {
  town(zn, {
    setback: 24,
    eaves: [-1, 7],
    rows: 3,
    domes: true,
    towers: 160,
    aqueduct: o.aqueduct ?? 85,
    aqueductTop: 32,
  });
}
