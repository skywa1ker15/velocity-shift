/**
 * World-destruction layer entry point (owner: world & destruction). Subscribes to the presentation
 * bus for fragment motion, cracked states and anything else the broken world shows as meshes.
 * Particles, dust, lettering and camera effects belong to the effects layer (fx/CombatFx.ts).
 */
import type { PresentationCtx, PresentationModule } from '../core/presentation';

export function attachDestruction(_ctx: PresentationCtx): PresentationModule {
  return {};
}
