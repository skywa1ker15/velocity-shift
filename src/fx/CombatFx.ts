/**
 * Combat effects layer entry point (owner: VFX & comic). Subscribes to the presentation bus for
 * slash profiles, sword-form effect packages, hit and destruction effects and slash lettering.
 */
import type { PresentationCtx, PresentationModule } from '../core/presentation';

export function attachCombatFx(_ctx: PresentationCtx): PresentationModule {
  return {};
}
