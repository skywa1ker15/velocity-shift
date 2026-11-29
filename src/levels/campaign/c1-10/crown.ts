/**
 * 1-10 GATEKEEPER — zone 2: the crown.
 *
 * The top of the signal Tower: a square terrace fifty metres across, a low parapet round it, a
 * bell frame on each corner, and astride the middle the colossus that has stood over Halcyon's
 * gate for a hundred years. Kite comes up the last stair onto its south side; it turns its head.
 * Three phases (combat/kinds/gatekeeper.ts): the ankle seals; a slammed arm to run up to a
 * shoulder seal (the left one holds the shard) while Stalkers drop off the bell frames; the bell
 * ropes, then up its rear thigh and spine to the crown. When phase three begins, the terrace's
 * east and west edges break away. The north gate opens when it falls.
 */
import type { EnemySpawn, FightDef } from '../../../campaign/contract';
import { lane } from '../../kit/joins';
import { gate } from '../../kit/parts';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { dressCrown, GROUND, HALF, PARAPET } from './tower';

export const FIGHT = 'c1-10-gk';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-10-b', seed: 11002, ground: GROUND });
  const b = zn.b;

  // ===== A. The last landing below the crown =========================================================
  {
    // (the roof walk round the belfry's last turn: open to the drop on one side, the crown ahead)
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 23, 10, 46);
    zn.pt(0, 0, z0 + 14);
    zn.pt(0, 0, z0 + 28);
    zn.pt(0, 0, z0 + 44);
    zn.z = z0 + 46;
    for (const z of [z0 + 10, z0 + 22, z0 + 34]) {
      b.solid({ p: [-4.6, 0.55, z], s: [0.8, 1.1, 8], mat: 'dark' });
      b.decor('box', [4.3, 2.2, z], [1.2, 4.4, 1.2], 'base');
    }
  }
  zn.comms({
    id: 'c1-10-crown',
    who: 'dess',
    on: 'zone:start',
    text: 'That is the crown. Kite, the gate guardian. It has never moved. Not once.',
  });

  // ===== B. The terrace ================================================================================
  const z0 = zn.z;
  const cz = z0 + HALF,
    cx = zn.x,
    y = zn.y;
  zn.checkpoint(z0 - 3);
  // the terrace: a middle slab, and the east and west edges that break away in phase three
  const band = 7;
  b.plat(cx, y, cz, HALF * 2 - band * 2, HALF * 2, { mat: 'base' });
  for (const sx of [-1, 1]) {
    // the corners of each edge stay (the bell frames stand on them); their middles go
    for (const sz of [-1, 1])
      b.plat(cx + sx * (HALF - band / 2), y, cz + sz * (HALF - 8), band, 16, { mat: 'base' });
    b.entity({
      type: 'structure',
      p: [cx + sx * (HALF - band / 2), y - 0.5, cz],
      // the edge, and its stretch of parapet
      parts: [
        { p: [0, 0, 0], s: [band, 1, HALF * 2 - 32], mat: 'alt' },
        {
          p: [sx * (band / 2 - PARAPET.t / 2), 0.5 + PARAPET.h / 2, 0],
          s: [PARAPET.t, PARAPET.h, HALF * 2 - 32],
          mat: 'dark',
        },
      ],
      steps: [{ t: 0.9, rot: [0, 0, 1, sx * 14], move: [sx * 0.8, -1.2, 0], ease: 'in' }],
      on: `boss:${FIGHT}:phase3`,
      warn: 1.6,
      fall: 1.8,
    });
    b.decor('box', [cx + sx * (HALF - band), y + 0.03, cz], [0.25, 0.06, HALF * 2 - 32], 'accent', {
      glow: 0.5,
    });
  }
  // the parapet: low walls round the edge (south and north each with a gap for the way in and out)
  const doorW = 6;
  for (const sz of [-1, 1]) {
    const zz = cz + sz * (HALF - PARAPET.t / 2);
    for (const side of [-1, 1]) {
      const x0 = cx + side * (doorW / 2),
        x1 = cx + side * HALF;
      b.solid({
        p: [(x0 + x1) / 2, y + PARAPET.h / 2, zz],
        s: [Math.abs(x1 - x0), PARAPET.h, PARAPET.t],
        mat: 'dark',
      });
    }
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      b.solid({
        p: [cx + sx * (HALF - PARAPET.t / 2), y + PARAPET.h / 2, cz + sz * (HALF - 8)],
        s: [PARAPET.t, PARAPET.h, 16 - PARAPET.t * 2],
        mat: 'dark',
      });
  // the north gate, raised when it falls
  gate(zn, cx, y, cz + HALF - PARAPET.t / 2, doorW, 3.4, 'z', `goal:${FIGHT}`);

  // the bell frames on the corners: a stone base, two posts, a yoke; the rope's cleat on the post
  // facing in (the rope is what the runner cuts; the bell is drawn by the boss's view)
  const ropes: [number, number, number, string][] = [];
  const frameTops: FightDef['floors'] = [];
  const links: NonNullable<FightDef['links']> = [];
  const FH = 6.5;
  let k = 0;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const fx = cx + sx * (HALF - 5),
        fz = cz + sz * (HALF - 5);
      b.solid({ p: [fx, y + FH / 2, fz], s: [4.4, FH, 4.4], mat: 'base' });
      b.decor('box', [fx, y + FH + 0.25, fz], [5, 0.5, 5], 'dark');
      for (const px of [-1.8, 1.8]) b.decor('box', [fx + px, y + FH + 3.5, fz], [0.5, 6.5, 0.5], 'dark');
      b.decor('box', [fx, y + FH + 6.6, fz], [4.6, 0.6, 0.7], 'dark');
      // the cleat: on the base's corner facing the colossus, at chest height
      const qx = fx - sx * 2.45,
        qz = fz - sz * 2.45;
      b.decor('box', [qx, y + 1.4, qz], [0.5, 0.25, 0.5], 'accent', { glow: 0.9 });
      b.decor('box', [qx, y + 1.4 + (FH + 6 - 1.4) / 2, qz], [0.08, FH + 6 - 1.4, 0.08], 'dark');
      ropes.push([qx - sx * 0.35, y + 1.4, qz - sz * 0.35, 'rope']);
      // where the Stalkers stand before they drop in, and the jump down
      const id = 'frame' + k++;
      frameTops.push({
        id,
        y: y + FH,
        poly: [
          [fx - 1.8, fz - 1.8],
          [fx + 1.8, fz - 1.8],
          [fx + 1.8, fz + 1.8],
          [fx - 1.8, fz + 1.8],
        ],
      });
      links.push({
        from: id,
        to: 'terrace',
        a: [fx - sx * 1.6, y + FH, fz - sz * 1.6],
        b: [fx - sx * 4.4, y, fz - sz * 4.4],
      });
    }

  // ===== C. The fights: the colossus, and the Stalkers it calls in phase two ==============================
  const terrace = {
    id: 'terrace',
    y,
    poly: [
      [cx - HALF + 1.2, cz - HALF + 1.2],
      [cx + HALF - 1.2, cz - HALF + 1.2],
      [cx + HALF - 1.2, cz + HALF - 1.2],
      [cx - HALF + 1.2, cz + HALF - 1.2],
    ] as [number, number][],
  };
  const gk: EnemySpawn = { kind: 'gatekeeper', p: [cx, y, cz], yaw: 0, asleep: true, wake: 18, line: ropes };
  const obstacles = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) => ({
      p: [cx + sx * (HALF - 5), y + FH / 2, cz + sz * (HALF - 5)] as [number, number, number],
      s: [4.4, FH, 4.4] as [number, number, number],
    })),
  );
  zn.fight({
    id: FIGHT,
    floors: [terrace],
    trigger: { p: [cx, y + 2, z0 + 4], s: [doorW + 6, 4, 5] },
    waves: [{ spawns: [gk] }],
    barriers: [{ p: [cx, y + 2, z0 + PARAPET.t / 2], s: [doorW, 4, PARAPET.t] }],
  });
  const st = (i: number): EnemySpawn => {
    const f = frameTops[i];
    const [x0, z0f] = f.poly[0];
    return { kind: 'stalker', p: [x0 + 1.8, f.y, z0f + 1.8], yaw: 0 };
  };
  zn.fight({
    id: FIGHT + '-wardens',
    floors: [terrace, ...frameTops],
    links,
    obstacles,
    waves: [{ spawns: [] }, { spawns: [st(0), st(3), st(1)], delay: 1.2 }],
  });
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Bring the Gatekeeper down' });
  zn.comms({
    id: 'c1-10-arm',
    who: 'dess',
    on: `boss:${FIGHT}:phase2`,
    text: 'When its arm comes down and rests, run up it. The shoulder seal!',
  });
  zn.comms({
    id: 'c1-10-bells',
    who: 'dess',
    on: `boss:${FIGHT}:phase3`,
    text: 'The bells, Kite. Cut a rope. Let it hear them.',
  });

  // the main line: in at the south door, through the fight (the autopilot fights it), and out at
  // the north gate once it is down
  zn.at(cx, y, z0 + 3, undefined, 1.2);
  // (the shard route stands on the colossus's left, so that it slams its left arm)
  zn.detour([cx - 6, y, z0 + 6, 'left', 1.4]);
  zn.at(cx - 8, y, cz - 12, 'hold', 1.4);
  zn.at(cx - 8, y, cz + HALF - 6, undefined, 1.4);
  zn.at(cx, y, cz + HALF + 1.5, undefined, 1.2);
  zn.z = cz + HALF;

  // ===== D. Out along the north walk to the shift ==========================================================
  lane(zn, 22, 8, { cp: true });

  // the shard: in the left shoulder seal (it follows the colossus; see combat/kinds/gatekeeper.ts).
  // Where it starts is inside the left shoulder of the standing colossus.
  zn.shard(cx - 7.5, y + 20.4, cz);

  dressCrown(zn, cz);
  return zn.close({ w: 6 });
}
