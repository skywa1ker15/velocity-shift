/**
 * 2-9 ARCHIVE OF THE FIRST RUNNER — zone 3: the inner vault.
 *
 * The four echoes done, the inner vault opens. A climb up its ring of shelves to the reading
 * room at the top, and on its desk the last thing Voss left: his name, and why he stopped running.
 */
import { readingDesk } from '../../kit/archive';
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { shaft } from '../../kit/shaft';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';

const GROUND = -6;

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-09-c', seed: 2903, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 8, 12, 16);
    zn.pt(0, 0, z0 + 14);
    zn.z = z0 + 16;
  }
  c.gaps(3, 3.2);
  c.collapseRun(4);
  c.stairs(3, 0.6);
  // ===== A. The ring of shelves ======================================================================
  shaft(zn, { w: 12, ledges: 9, wallMat: 'dark', ledgeMat: 'alt' });
  c.wallChain();
  c.gaps(2, 3.2);
  c.wallChain();

  // ===== B. Voss's reading room ========================================================================
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 9, 14, 18);
    zn.checkpoint(z0 + 3);
    readingDesk(zn, x, y, z0 + 11, 'x');
    zn.page('c2-09-voss', x, y + 1, z0 + 11);
    zn.goal({
      id: 'vault',
      kind: 'reach',
      p: [x, y + 1.5, z0 + 6],
      s: [14, 3, 3],
      label: 'Open the inner vault',
    });
    zn.comms({
      id: 'c2-09-voss',
      who: 'kite',
      at: { p: [x, y + 2, z0 + 9], s: [6, 4, 3] },
      text: 'Voss. The First Runner had a name, and he wrote it down.',
    });
    zn.pt(-4, 0, z0 + 11);
    zn.pt(0, 0, z0 + 17);
    zn.z = z0 + 18;
  }
  lane(zn, 10, 10);

  densify(zn);
  zn.dressing = { districts: {}, density: 0, kerbs: false, details: [], groundPlane: false };
  return zn.close({ w: 8 });
}
