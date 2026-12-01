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
// progression: Chapter 1's pack hunter and heavy
import { mason } from './mason';
import { skitter } from './skitter';
// chapter 2 (maren): the Lancer (ranged) and the Skimmer (flyer)
import { lancer } from './lancer';
import { skimmer } from './skimmer';
import { tidemother } from './tidemother';
// chapter 3 (emberlock): the Forgehand, the Tinker and its turrets
import { forgehand } from './forgehand';
import { tinker } from './tinker';
import { turret } from './turret';
import { anvil, chorus, curator, prime } from './anvil';

const kinds = new Map<EnemyKind, EnemyKindDef>();

export function registerEnemyKind(def: EnemyKindDef) {
  kinds.set(def.kind, def);
}
export const enemyKind = (kind: EnemyKind): EnemyKindDef | undefined => kinds.get(kind);

registerEnemyKind(stalker);
registerEnemyKind(bulwark);
registerEnemyKind(skitter);
registerEnemyKind(mason);
registerEnemyKind(lancer); // chapter 2 (maren)
registerEnemyKind(skimmer); // chapter 2 (maren)
registerEnemyKind(tidemother); // chapter 2 (maren): the boss
registerEnemyKind(forgehand); // chapter 3 (emberlock)
registerEnemyKind(tinker); // chapter 3 (emberlock)
registerEnemyKind(turret); // chapter 3 (emberlock)
registerEnemyKind(anvil); // chapter 3 (emberlock): Regent Anvil, the boss
// the generated chapters' bosses: the same phase boss under their own names and looks
registerEnemyKind(chorus);
registerEnemyKind(prime);
registerEnemyKind(curator);
registerEnemyKind(sable); // bosses:
registerEnemyKind(gatekeeper); // bosses:
