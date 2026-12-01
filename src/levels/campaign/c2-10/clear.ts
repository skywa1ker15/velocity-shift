/**
 * 2-10 TIDEMOTHER — zone 5: the rain stops.
 *
 * Back up out of the drained bowl to the amphitheatre's rim. For the first time since the Undertow
 * the rain has stopped, and the water in the streets is going down.
 */
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp } from '../../kit/maren';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';

const GROUND = -14;

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-10-e', seed: 21005, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 8, 12, 16);
    zn.pt(0, 0, z0 + 14);
    zn.z = z0 + 16;
  }
  c.stairs(4, 0.8);
  c.gaps(2, 3.2);
  c.stairs(3, 0.8);
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 10, 16, 20);
    zn.checkpoint(z0 + 3);
    gaslamp(zn, x - 6, y, z0 + 8, 3.4, 1);
    gaslamp(zn, x + 6, y, z0 + 8, 3.4, -1);
    zn.goal({ id: 'no-falls', kind: 'level', rule: 'no-falls', optional: true, label: 'No falls' });
    zn.goal({ id: 'rim', kind: 'reach', p: [x, y + 1.5, z0 + 14], s: [14, 3, 3], label: 'Climb to the rim' });
    zn.comms({
      id: 'c2-10-rain',
      who: 'kite',
      at: { p: [x, y + 2, z0 + 14], s: [14, 4, 3] },
      text: "Listen. The rain's stopped. First time since the Undertow.",
    });
    zn.pt(0, 0, z0 + 18);
    zn.z = z0 + 20;
  }
  lane(zn, 10, 10);

  densify(zn);
  zn.dressing = {
    districts: { rooftops: 0.4 },
    only: { rooftops: ['mast'] },
    density: 0.15,
    kerbs: true,
    details: [],
  };
  return zn.close({ w: 8 });
}
