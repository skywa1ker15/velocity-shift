/**
 * Fights never hold the way on (player request, 2026-12-02): only a boss has to be beaten.
 *
 * A zone's ordinary fights used to gate it. Their "clear" goals were required, their barriers
 * shut the runner into the arena, and the gates beyond them waited for the clear. This pass,
 * applied to every built campaign zone, keeps the fights as they are (the enemies still come for
 * the runner, and beating them still counts) but:
 *  - makes their "clear" goals optional, so the exit opens without them;
 *  - drops their barriers, so the runner can always leave the arena;
 *  - opens whatever waited on the clear (an arena's exit gate, a bridge) as the fight starts.
 *
 * A fight with a boss in it (the Gatekeeper, Sable, the Tidemother, Regent Anvil, the Chorus,
 * Warden-Prime, the Curator) is left alone: the boss must be beaten to finish. So is a fight that
 * is a hold-out objective (defend a core, survive the waves).
 */
import type { LevelData } from '../types';

export const BOSS_KINDS: ReadonlySet<string> = new Set([
  'gatekeeper',
  'sable',
  'tidemother',
  'anvil',
  'chorus',
  'prime',
  'curator',
]);

export function openFights(d: LevelData): LevelData {
  const c = d.campaign;
  if (!c?.fights?.length) return d;
  // (a fight that is itself the objective stays as it is: a zone where a core is defended (1-8's
  // junction hall), or waves are survived, has nothing to run past)
  if ((c.goals ?? []).some((g) => g.kind === 'defend')) return d;
  const held = new Set((c.goals ?? []).flatMap((g) => (g.kind === 'survive' && g.fight ? [g.fight] : [])));
  const open = c.fights.filter(
    (f) => !held.has(f.id) && !f.waves.some((w) => w.spawns.some((s) => BOSS_KINDS.has(s.kind))),
  );
  if (!open.length) return d;
  const ids = new Set(open.map((f) => f.id));
  for (const f of open) if (f.barriers) f.barriers = [];
  // what waited on a clear now waits on the fight starting
  const startOf = new Map<string, string>();
  for (const g of c.goals ?? [])
    if (g.kind === 'clear' && ids.has(g.fight)) {
      g.optional = true;
      startOf.set(`goal:${g.id}`, `fight:${g.fight}:start`);
    }
  for (const id of ids) startOf.set(`fight:${id}:clear`, `fight:${id}:start`);
  for (const e of d.entities as { on?: string }[]) {
    const to = e.on !== undefined ? startOf.get(e.on) : undefined;
    if (to) e.on = to;
  }
  return d;
}
