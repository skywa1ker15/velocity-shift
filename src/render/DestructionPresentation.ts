/**
 * World-destruction layer entry point (owner: world & destruction).
 *
 * It listens to the presentation bus and moves meshes: when `destroy` arrives it tells the
 * breakable view how the object comes apart (the prop group's `BREAK_PROFILES` entry, the
 * distance, whether a blade, a body, a chain reaction or an explosion did it), keeps the crack
 * marks on objects that are next in a chain, sets the fragment budget from the graphics tier, and
 * provides `ctx.destructibles`. Particles, dust, lettering and camera effects belong to the
 * effects layer (fx/CombatFx.ts), driven by the same events.
 */
import type { DestructibleView, PresentationCtx, PresentationModule } from '../core/presentation';
import type { Simulation } from '../gameplay/Simulation';
import { BREAK_PROFILES } from '../levels/world/cascade';
import { worldRuntimeFor, type WorldRuntime } from '../levels/world/WorldRuntime';
import { breakableViewFor, FRAGMENT_BUDGET, type BreakableView } from './BreakableView';

/** Fragments alive at once for a particle density (0.35 on the low tier .. 1 on the highest). */
export function fragmentBudget(density: number): number {
  const t = Math.max(0, Math.min(1, (density - 0.35) / 0.65));
  return Math.round(FRAGMENT_BUDGET.min + (FRAGMENT_BUDGET.max - FRAGMENT_BUDGET.min) * t);
}

export function attachDestruction(ctx: PresentationCtx): PresentationModule {
  let sim: Simulation | null = null;
  let view: BreakableView | null = null;
  let world: WorldRuntime | null = null;

  const api: DestructibleView = {
    state(index) {
      if (!sim) return 'intact';
      if (sim.broken[index]) return 'broken';
      return view?.isCracked(index) ? 'cracked' : 'intact';
    },
    group: (index) => world?.groupOf(index)?.index ?? -1,
    profile(index) {
      const g = world?.groupOf(index);
      return g ? BREAK_PROFILES[g.group.behaviour] : null;
    },
  };
  ctx.destructibles = api;

  const off = ctx.bus.on('destroy', (ev) => {
    if (!view) return;
    // caught in an explosion: it is blown away from the charge whatever its own group does
    const charge = world ? world.blastSource(ev.index) : -1;
    const def = charge >= 0 ? sim?.data.breakables[charge] : undefined;
    view.release(ev.index, {
      by: ev.by,
      profile: def ? BREAK_PROFILES.explode : ev.profile,
      dist: ev.dist,
      from: def ? def.p : undefined,
    });
  });

  return {
    level(s) {
      sim = s;
      view = breakableViewFor(s);
      world = worldRuntimeFor(s);
    },
    clear() {
      sim = null;
      view = null;
      world = null;
    },
    frame() {
      if (!view) return;
      view.budget = fragmentBudget(ctx.density());
      // leans are world motion, not camera motion: they only stop when motion is turned right down
      view.bending = ctx.motion().intensity > 0.05;
      view.setCracked(world ? world.waiting() : NONE);
    },
    dispose() {
      off();
      if (ctx.destructibles === api) ctx.destructibles = null;
    },
  };
}

const NONE: number[] = [];
