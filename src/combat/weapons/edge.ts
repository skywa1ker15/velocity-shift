/**
 * Weapon 0, the Shift Edge: the existing sword as the first implementation of the weapon interface.
 *
 * It adds nothing of its own. The sword's state machine, timing and sweep stay in gameplay/Sword.ts
 * and the simulation's own sword step (`Simulation.tickBlade`) still runs them, so courses and
 * campaign zones swing the very same blade. In a zone that step also sweeps the enemies, and
 * `CombatSim.onSwordHit` turns each cut into a blow.
 */
import { SwordPhase } from '../../gameplay/Sword';
import type { InputFrame } from '../../movement/types';
import { registerWeapon, type Weapon, type WeaponCtx } from '../Weapon';

export class EdgeWeapon implements Weapon {
  readonly id = 'edge' as const;
  private committed = false;

  get busy() {
    return this.committed;
  }
  tick(inp: InputFrame, ctx: WeaponCtx) {
    ctx.sim.tickBlade(inp);
    this.committed = ctx.sim.sword.committed;
  }
  // fangs: a switch to the sword ends with it drawn, in the guard (the quarter-second switch is
  // its draw). Only reached through the rack's switch, so a zone with the sword alone never calls it.
  equip(ctx: WeaponCtx) {
    const sw = ctx.sim.sword;
    sw.reset();
    sw.phase = SwordPhase.Ready;
  }
  holster(ctx: WeaponCtx) {
    ctx.sim.sword.reset();
    this.committed = false;
  }
  reset() {
    // the simulation resets the sword itself on every respawn
    this.committed = false;
  }
}

registerWeapon('edge', () => new EdgeWeapon());
