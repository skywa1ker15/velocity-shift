/**
 * A bare crown terrace for the boss tests: the Gatekeeper astride the middle of an octagonal floor,
 * four bell ropes round it, and the wardens' fight (phase two's Stalkers) on the same floor.
 */
import type { CampaignSimOptions, EnemySpawn, FightDef } from '../../src/campaign/contract';
import { makeArena, type Arena } from './combat-arena';

export const TERRACE = 25;
export const octagon = (r: number, cx = 0, cz = 0): [number, number][] =>
  Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    return [cx + Math.cos(a) * r, cz + Math.sin(a) * r] as [number, number];
  });

export const ROPES: [number, number, number, string][] = [
  [17.5, 1.4, 9, 'rope'],
  [-17.5, 1.4, 9, 'rope'],
  [17.5, 1.4, -9, 'rope'],
  [-17.5, 1.4, -9, 'rope'],
];

export function gatekeeperFights(): FightDef[] {
  const floors = [{ id: 'terrace', y: 0, poly: octagon(TERRACE) }];
  const gk: EnemySpawn = { kind: 'gatekeeper', p: [0, 0, 0], yaw: 0, asleep: true, wake: 30, line: ROPES };
  const st = (x: number, z: number): EnemySpawn => ({ kind: 'stalker', p: [x, 0, z] });
  return [
    { id: 'gk', floors, trigger: { p: [0, 1, -20], s: [12, 4, 6] }, waves: [{ spawns: [gk] }] },
    {
      id: 'gk-wardens',
      floors,
      waves: [{ spawns: [] }, { spawns: [st(16, 12), st(-16, 12), st(0, 21)], delay: 1.5 }],
    },
  ];
}

export async function gatekeeperArena(options: Partial<CampaignSimOptions> = {}): Promise<Arena> {
  return makeArena({ fights: gatekeeperFights(), spawn: [0, 0, -22], ground: 30, options });
}
