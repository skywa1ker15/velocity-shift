/**
 * The physics library, which is most of the game's download: it is fetched on its own, behind the
 * title, and nothing may use it before `initPhysics` has resolved. (In a build its WebAssembly is a
 * file by itself: see vite.config.ts.)
 */
import type Rapier from '@dimforge/rapier3d-compat';

export let rapier: typeof Rapier;

let ready: Promise<void> | null = null;
/** Fetch and start the physics, once. After a failure the next call tries again. */
export function initPhysics(): Promise<void> {
  ready ??= import('@dimforge/rapier3d-compat')
    .then(async (m) => {
      await m.default.init();
      rapier = m.default;
    })
    .catch((err) => {
      ready = null;
      throw err;
    });
  return ready;
}
