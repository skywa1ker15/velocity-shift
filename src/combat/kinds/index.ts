/**
 * The enemy kinds that exist in this build. A new enemy type is one new file in this folder that
 * exports an `EnemyKindDef`, plus one line here. Kinds a level asks for that are not here yet are
 * skipped (and listed in `CombatSim.unbuilt`), never half-made.
 */
import type { EnemyKind } from '../../campaign/contract';
import type { EnemyKindDef } from '../types';
import { bulwark } from './bulwark';
// bosses: the Chapter 1 mini-boss and boss
import { gatekeeper } from './gatekeeper';
import { sable } from './sable';
import { stalker } from './stalker';

const kinds = new Map<EnemyKind, EnemyKindDef>();

export function registerEnemyKind(def: EnemyKindDef) {
  kinds.set(def.kind, def);
}
export const enemyKind = (kind: EnemyKind): EnemyKindDef | undefined => kinds.get(kind);

registerEnemyKind(stalker);
registerEnemyKind(bulwark);
registerEnemyKind(sable); // bosses:
registerEnemyKind(gatekeeper); // bosses:
