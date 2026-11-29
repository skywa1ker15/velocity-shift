/**
 * The trial room's geometry (see trial.ts): a walled courtyard with things to cut and nothing that
 * can hurt the runner. Loaded on demand, like a zone.
 */
import type { ChapterId } from '../../campaign/contract';
import { tileRoof, wallLantern } from '../../levels/kit/halcyon';
import { Zone } from '../../levels/kit/zone';
import type { LevelData } from '../../levels/types';
import { trialId } from './trialIds';

/** The courtyard. Deterministic, built from the level kit like every zone. */
export function buildTrialRoom(chapter: ChapterId): LevelData {
  // the yard is a terrace over the street (ground below), so standing on it is never a fall
  const zn = new Zone({ id: trialId(chapter), seed: 7100 + chapter, ground: -3 });
  const b = zn.b;
  const z0 = zn.z - 4;
  // the yard: one wide floor with low walls round it, so nothing can fall
  b.plat(0, 0, z0 + 22, 22, 46);
  for (const sx of [-1, 1]) {
    b.decor('box', [sx * 11.6, 1.4, z0 + 22], [1.2, 2.8, 46], 'base');
    wallLantern(zn, sx * 10.9, 2.6, z0 + 12, sx > 0 ? -1 : 1);
    wallLantern(zn, sx * 10.9, 2.6, z0 + 32, sx > 0 ? -1 : 1);
  }
  b.decor('box', [0, 1.4, z0 - 1], [24, 2.8, 1.2], 'base');
  // a run of crates and barrels down the middle, practice targets either side
  for (let i = 0; i < 6; i++) {
    b.breakable(i % 2 ? 'barrel' : 'crate', (i % 3) - 1, 0, z0 + 8 + i * 4.2, { yaw: i * 0.4 });
  }
  for (let i = 0; i < 4; i++) {
    b.breakable('target', -6.5, 0, z0 + 10 + i * 7, { yaw: Math.PI / 2 });
    b.breakable('target', 6.5, 0, z0 + 13 + i * 7, { yaw: -Math.PI / 2 });
  }
  // steps to jump from, for an air cut
  b.plat(-7.5, 1.2, z0 + 40, 4, 3);
  b.plat(-7.5, 2.4, z0 + 43, 4, 3);
  tileRoof(zn, 0, 2.8, z0 + 50, 24, 4, 'x');
  zn.pt(0, 0, z0 + 20);
  zn.pt(0, 0, z0 + 44);
  zn.z = z0 + 46;
  zn.dressing = { density: 0.2, details: [], flora: 0.3 };
  return zn.close({ w: 8 });
}
