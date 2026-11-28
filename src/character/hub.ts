/**
 * Where the character layer finds the pieces Game.ts constructs: the first-person body and the
 * full-figure runners register themselves here when built, and `attachCharacter` (the layer's
 * entry point) drives them from the presentation bus. This keeps the wiring inside
 * src/character, so the hub in Game.ts needs no edits.
 */
import type { Body } from './Body';
import type { Runner } from './Runner';

export const characterHub = {
  body: null as Body | null,
  runners: new Set<Runner>(),
};
