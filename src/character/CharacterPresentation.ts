/**
 * Character layer entry point (owner: character & sword). Subscribes to the presentation bus for
 * everything the character and sword do beyond what Body already handles: sword forms and their
 * transformation, attack follow-through, guardian figures.
 */
import type { PresentationCtx, PresentationModule } from '../core/presentation';

export function attachCharacter(_ctx: PresentationCtx): PresentationModule {
  return {};
}
