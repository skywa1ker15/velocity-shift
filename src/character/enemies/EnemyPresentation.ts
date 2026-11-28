/**
 * Enemy presentation entry point (owner: enemy and pickup presentation). Draws and animates the
 * enemies the combat simulation publishes (`sim.combat.enemies`), their tells, hits and defeats,
 * and the Keystone shard. Reads only; it never changes the simulation.
 */
import type { PresentationCtx, PresentationModule } from '../../core/presentation';

export function attachEnemies(_ctx: PresentationCtx): PresentationModule {
  return {};
}
